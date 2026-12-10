import test from 'node:test';
import assert from 'node:assert/strict';
import { NO_SIGNAL, formatSignalState, formatSignalValue } from '../WebUI/src/preview/signalProbeFormat.mjs';

test('formats CV, Hz, audio dBFS, gate and poly channels', () => {
  assert.equal(formatSignalValue({ value: 0.12345, activeChannels: 1, valid: true }, { type: 'cv', unit: 'V' }), '0.123 V [1 ch]');
  assert.equal(formatSignalValue({ value: 440, activeChannels: 1, valid: true }, { type: 'cv', unit: 'Hz' }), '440 Hz [1 ch]');
  assert.equal(formatSignalValue({ value: 0.5, peak: 1, activeChannels: 1, valid: true }, { type: 'audio', unit: 'dBFS' }), '0 dBFS [1 ch]');
  assert.equal(formatSignalValue({ value: 1, activeChannels: 1, valid: true }, { type: 'gate', unit: '0/1' }), '1 0/1 [1 ch]');
  assert.equal(formatSignalValue({ value: 0, activeChannels: 4, valid: true }, { type: 'cv' }), '0 V [POLY 4 ch]');
});

test('formats no-signal and audio-stopped states, clamps channels', () => {
  assert.equal(formatSignalValue({ value: 1, activeChannels: 99, valid: true }, { type: 'cv' }).endsWith('[POLY 16 ch]'), true);
  assert.equal(formatSignalValue({ value: 1, activeChannels: 1, valid: false }, { type: 'audio' }), NO_SIGNAL);
  assert.deepEqual(formatSignalState({ snapshot: { value: 1, peak: 1, activeChannels: 2, valid: true }, audioRunning: false, type: 'audio' }).state, 'no-signal');
  assert.deepEqual(formatSignalState({ snapshot: null, audioRunning: true, type: 'cv' }).value, NO_SIGNAL);
  assert.equal(formatSignalState({ snapshot: { value: 0, peak: 0, activeChannels: 1, valid: true }, type: 'audio' }).value, `-inf dBFS [1 ch]`);
});
