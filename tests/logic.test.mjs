// Runs the pure logic embedded in moov.html (<script id="logic">) under Node.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const html = readFileSync(fileURLToPath(new URL('../moov.html', import.meta.url)), 'utf8');
const match = html.match(/<script id="logic">([\s\S]*?)<\/script>/);
if (!match) throw new Error('logic script not found in moov.html');
const ctx = { Uint8Array, DataView, ArrayBuffer, Math, Number, String, Array, Object, JSON };
vm.createContext(ctx);
vm.runInContext(match[1] + '\nthis.MoovLogic = MoovLogic;', ctx);
const L = ctx.MoovLogic;

const dv = (bytes) => new DataView(new Uint8Array(bytes).buffer);

test('encodeSpeed rounds instead of truncating', () => {
  assert.deepEqual([...L.encodeSpeed(5.1)], [0x02, 0xFE, 0x01]); // 510
  assert.deepEqual([...L.encodeSpeed(8)], [0x02, 0x20, 0x03]);   // 800
});

test('parseTreadmillSpeed reads speed when present', () => {
  assert.equal(L.parseTreadmillSpeed(dv([0x00, 0x00, 0xFE, 0x01])), 5.1);
});

test('parseTreadmillSpeed returns null when More Data flag set or too short', () => {
  assert.equal(L.parseTreadmillSpeed(dv([0x01, 0x00, 0xFE, 0x01])), null);
  assert.equal(L.parseTreadmillSpeed(dv([0x00, 0x00])), null);
});

test('parseControlResponse', () => {
  assert.deepEqual({ ...L.parseControlResponse(dv([0x80, 0x02, 0x01])) }, { requestOp: 2, result: 1, ok: true });
  assert.deepEqual({ ...L.parseControlResponse(dv([0x80, 0x08, 0x02])) }, { requestOp: 8, result: 2, ok: false });
  assert.equal(L.parseControlResponse(dv([0x02, 0x01, 0x01])), null);
  assert.equal(L.parseControlResponse(dv([0x80])), null);
});

test('formatDuration', () => {
  assert.equal(L.formatDuration(0), '0:00');
  assert.equal(L.formatDuration(65), '1:05');
  assert.equal(L.formatDuration(3725), '1:02:05');
  assert.equal(L.formatDuration(-5), '0:00');
  assert.equal(L.formatDuration(59.4), '1:00'); // rounds up partial seconds for countdowns
});

test('parseDuration', () => {
  assert.equal(L.parseDuration('1:05'), 65);
  assert.equal(L.parseDuration('1:5'), 65);
  assert.equal(L.parseDuration('90'), 90);
  assert.equal(L.parseDuration(' 2:00 '), 120);
  assert.equal(L.parseDuration('1:02:03'), 3723);
  assert.ok(Number.isNaN(L.parseDuration('abc')));
  assert.ok(Number.isNaN(L.parseDuration('-1:00')));
  assert.ok(Number.isNaN(L.parseDuration('1:75')));
  assert.ok(Number.isNaN(L.parseDuration('')));
});

test('validateBlock bounds', () => {
  assert.equal(L.validateBlock({ name: 'Run', duration: 60, speed: 8 }).ok, true);
  assert.equal(L.validateBlock({ name: '', duration: 60, speed: 8 }).block.name, 'Block');
  assert.equal(L.validateBlock({ name: 'x', duration: 4, speed: 8 }).ok, false);
  assert.equal(L.validateBlock({ name: 'x', duration: 14401, speed: 8 }).ok, false);
  assert.equal(L.validateBlock({ name: 'x', duration: 60, speed: 0.9 }).ok, false);
  assert.equal(L.validateBlock({ name: 'x', duration: 60, speed: 14.1 }).ok, false);
  assert.equal(L.validateBlock({ name: 'x', duration: NaN, speed: 5 }).ok, false);
  assert.equal(L.validateBlock({ name: 'x', duration: 60, speed: NaN }).ok, false);
});

test('buildStartToRun produces 30 sessions with warm-up/cool-down', () => {
  const s = L.buildStartToRun(5, 8);
  assert.equal(s.length, 30);
  for (const sess of s) {
    assert.deepEqual({ ...sess.blocks[0] }, { name: 'Warm-up walk', duration: 300, speed: 5 });
    assert.deepEqual({ ...sess.blocks.at(-1) }, { name: 'Cool-down walk', duration: 300, speed: 5 });
    for (const b of sess.blocks) assert.equal(L.validateBlock(b).ok, true);
  }
  assert.equal(s[0].week, 1);
  assert.ok(s[0].blocks.some(b => b.name === 'Run' && b.speed === 8));
  const last = s[29];
  assert.equal(last.week, 10);
  assert.ok(last.blocks.some(b => b.name === 'Run' && b.duration === 1800));
  assert.equal(new Set(s.map(x => x.id)).size, 30);
});

test('timelineAt boundaries', () => {
  const blocks = [{ duration: 60, speed: 5 }, { duration: 30, speed: 8 }];
  assert.equal(L.totalDuration(blocks), 90);
  assert.deepEqual({ ...L.timelineAt(blocks, 0) }, { index: 0, blockElapsed: 0, blockRemaining: 60, totalRemaining: 90, done: false });
  assert.deepEqual({ ...L.timelineAt(blocks, 60) }, { index: 1, blockElapsed: 0, blockRemaining: 30, totalRemaining: 30, done: false });
  assert.deepEqual({ ...L.timelineAt(blocks, 89.5) }, { index: 1, blockElapsed: 29.5, blockRemaining: 0.5, totalRemaining: 0.5, done: false });
  assert.deepEqual({ ...L.timelineAt(blocks, 90) }, { index: 1, blockElapsed: 30, blockRemaining: 0, totalRemaining: 0, done: true });
  assert.deepEqual({ ...L.timelineAt(blocks, 500) }, { index: 1, blockElapsed: 30, blockRemaining: 0, totalRemaining: 0, done: true });
  assert.equal(L.timelineAt([], 0).done, true);
});
