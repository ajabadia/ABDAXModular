import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiveRecorder } from '@abdsynths/shared/utils/LiveRecorder.js';
import { createLiveRecordingSession, normalizeWavFilename } from '@abdsynths/shared/utils/LiveRecordingSession.js';

test('normalizeWavFilename sanea caracteres y asegura extension .wav', () => {
  assert.equal(normalizeWavFilename('mi patch:1'), 'mi patch_1.wav');
  assert.equal(normalizeWavFilename('toma.WAV'), 'toma.WAV');
  assert.match(normalizeWavFilename('', 'abdm'), /^abdm-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}\.wav$/);
});

test('createLiveRecorder soporta mono (1 ch) y estereo (2 ch) a 16 y 32 bits', () => {
  const mono = createLiveRecorder({ sampleRate: 48000, bitDepth: 16, channels: 1, maxSeconds: 1 });
  mono.push([new Float32Array([0.5, -0.5]), new Float32Array([0.1, -0.1])]);
  const outMono = mono.stop();
  assert.equal(outMono.channels, 1);
  assert.equal(outMono.frames, 2);
  assert.equal(outMono.wavBuffer.byteLength, 44 + 4);

  const stereo32 = createLiveRecorder({ sampleRate: 48000, bitDepth: 32, channels: 2, maxSeconds: 1 });
  stereo32.push([new Float32Array([0.25]), new Float32Array([-0.25])]);
  const outStereo = stereo32.stop();
  assert.equal(outStereo.channels, 2);
  assert.equal(outStereo.wavBuffer.byteLength, 44 + 8);
});

test('createLiveRecordingSession captura bloques y dispara onComplete y estado', async () => {
  const states = [];
  let completed = null;
  const fakeProcessor = { onaudioprocess: null, connect() {}, disconnect() {} };
  const fakeNode = { connect() {}, disconnect() {} };
  const fakeCtx = {
    sampleRate: 48000,
    state: 'running',
    destination: {},
    createScriptProcessor: () => fakeProcessor,
  };
  const session = createLiveRecordingSession({
    getAudioSource: () => ({ ctx: fakeCtx, node: fakeNode }),
    onStateChange: (s) => states.push(s),
    onComplete: (res) => { completed = res; },
  });

  const ok = await session.start({ filename: 'demo-take', bitDepth: 32, channels: 1, maxSeconds: 10 });
  assert.equal(ok, true);
  assert.equal(session.isRecording(), true);
  const inL = new Float32Array([0.2, 0.4]);
  const inR = new Float32Array([0.2, 0.4]);
  const outL = new Float32Array(2);
  fakeProcessor.onaudioprocess({
    inputBuffer: { numberOfChannels: 2, getChannelData: (c) => (c === 0 ? inL : inR) },
    outputBuffer: { numberOfChannels: 1, getChannelData: () => outL },
  });
  const stopped = session.stop();
  assert.equal(session.isRecording(), false);
  assert.equal(stopped.frames, 2);
  assert.equal(completed.filename, 'demo-take.wav');
  assert.equal(completed.bitDepth, 32);
  assert.equal(completed.channels, 1);
  assert.equal(states.at(-1).recording, false);
});
