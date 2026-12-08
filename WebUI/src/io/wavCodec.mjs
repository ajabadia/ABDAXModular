/**
 * Codec RIFF/WAVE puro (sin Node/DOM). PCM 16/24-bit y IEEE float 32-bit.
 */

const RIFF = 0x46464952; // 'RIFF'
const WAVE = 0x45564157; // 'WAVE'
const FMT  = 0x20746d66; // 'fmt '
const DATA = 0x61746164; // 'data'

const u32le = (v, o) => (v.getUint32(o, true));
const u16le = (v, o) => (v.getUint16(o, true));
const str4 = (v, o) => String.fromCharCode(v.getUint8(o), v.getUint8(o+1), v.getUint8(o+2), v.getUint8(o+3));

const clamp = (x, lo, hi) => (x < lo ? lo : (x > hi ? hi : x));

const writeStr = (view, off, s) => { for (let i = 0; i < s.length; i += 1) view.setUint8(off + i, s.charCodeAt(i)); };

const toChannels = (channels) => {
  if (!Array.isArray(channels) || channels.length === 0) throw new Error('wav: channels required');
  const ch = channels.map((c) => (c instanceof Float32Array ? c : Float32Array.from(c || [])));
  const len = ch[0].length;
  for (const c of ch) if (c.length !== len) throw new Error('wav: channel length mismatch');
  return { ch, len, numChannels: ch.length };
};

/**
 * Codifica canales float [-1,1] a RIFF/WAVE.
 * bitDepth: 16 (PCM) o 32 (IEEE float). sampleRate por defecto 48000.
 */
export function encodeWav({ channels, sampleRate = 48000, bitDepth = 16 } = {}) {
  if (bitDepth !== 16 && bitDepth !== 32) throw new Error(`wav: unsupported bitDepth ${bitDepth}`);
  if (!Number.isFinite(sampleRate) || sampleRate <= 0) throw new Error('wav: invalid sampleRate');
  const { ch, len, numChannels } = toChannels(channels);
  const bytesPerSample = bitDepth / 8;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = len * blockAlign;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  writeStr(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(view, 8, 'WAVE');
  writeStr(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // fmt chunk size
  view.setUint16(20, bitDepth === 32 ? 3 : 1, true); // format: 3=float,1=PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitDepth, true);
  writeStr(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  let off = 44;
  for (let i = 0; i < len; i += 1) {
    for (let c = 0; c < numChannels; c += 1) {
      const s = clamp(ch[c][i] ?? 0, -1, 1);
      if (bitDepth === 16) {
        const v = s < 0 ? Math.round(s * 0x8000) : Math.round(s * 0x7fff);
        view.setInt16(off, clamp(v, -0x8000, 0x7fff), true);
        off += 2;
      } else {
        view.setFloat32(off, s, true);
        off += 4;
      }
    }
  }
  return buffer;
}

const readSample = (view, off, bitDepth, format) => {
  if (format === 3 && bitDepth === 32) return view.getFloat32(off, true);
  if (format === 1 && bitDepth === 16) return view.getInt16(off, true) / 0x8000;
  if (format === 1 && bitDepth === 24) {
    const b0 = view.getUint8(off);
    const b1 = view.getUint8(off + 1);
    const b2 = view.getUint8(off + 2);
    let v = b0 | (b1 << 8) | (b2 << 16);
    if (v & 0x800000) v |= ~0xffffff;
    return v / 0x800000;
  }
  if (format === 1 && bitDepth === 8) return (view.getUint8(off) - 128) / 128;
  throw new Error(`wav: unsupported format ${format}/${bitDepth}`);
};

/**
 * Decodifica cabecera y muestras RIFF/WAVE.
 * Soporta PCM 16/24/8-bit y IEEE float 32-bit. Salta chunks extra (LIST/JUNK/bext).
 */
export function decodeWavHeaderAndSamples(buffer) {
  if (!buffer || (buffer.byteLength ?? 0) < 44) throw new Error('wav: buffer too small');
  const view = buffer instanceof DataView ? buffer : new DataView(buffer.buffer ? buffer.buffer : buffer, buffer.byteOffset || 0, buffer.byteLength);
  const size = view.byteLength;
  if (size < 12) throw new Error('wav: buffer too small');
  if (str4(view, 0) !== 'RIFF' || str4(view, 8) !== 'WAVE') throw new Error('wav: not a RIFF/WAVE file');

  let offset = 12;
  let fmt = null;
  let dataOff = -1;
  let dataSize = 0;
  while (offset + 8 <= size) {
    const id = u32le(view, offset);
    const chunkSize = u32le(view, offset + 4);
    const chunkData = offset + 8;
    if (chunkData + chunkSize > size && id !== DATA) {
      // some writers lie about last chunk size; tolerate if it's data
    }
    if (id === FMT) {
      if (chunkSize < 16 || chunkData + 16 > size) throw new Error('wav: truncated fmt chunk');
      fmt = {
        format: u16le(view, chunkData),
        numChannels: u16le(view, chunkData + 2),
        sampleRate: u32le(view, chunkData + 4),
        blockAlign: u16le(view, chunkData + 12),
        bitDepth: u16le(view, chunkData + 14),
      };
    } else if (id === DATA) {
      dataOff = chunkData;
      dataSize = Math.min(chunkSize, size - chunkData);
      break; // data found; ignore trailing chunks
    }
    // advance to next chunk (word-aligned)
    const next = offset + 8 + chunkSize + (chunkSize % 2);
    if (next <= offset) break;
    offset = next;
  }

  if (!fmt) throw new Error('wav: missing fmt chunk');
  if (dataOff < 0) throw new Error('wav: missing data chunk');
  const { format, numChannels, sampleRate, bitDepth } = fmt;
  if (!(numChannels >= 1) || !(sampleRate > 0)) throw new Error('wav: invalid fmt');
  const bytesPerSample = bitDepth / 8;
  if (bytesPerSample <= 0) throw new Error('wav: invalid bit depth');
  const frameBytes = numChannels * bytesPerSample;
  if (frameBytes <= 0) throw new Error('wav: invalid frame size');
  const frameCount = Math.floor(dataSize / frameBytes);

  const channels = Array.from({ length: numChannels }, () => new Float32Array(frameCount));
  for (let i = 0; i < frameCount; i += 1) {
    for (let c = 0; c < numChannels; c += 1) {
      const off = dataOff + i * frameBytes + c * bytesPerSample;
      channels[c][i] = readSample(view, off, bitDepth, format);
    }
  }
  return { sampleRate, numChannels, bitDepth, channels };
}
