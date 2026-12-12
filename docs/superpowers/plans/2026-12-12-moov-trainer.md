# Moov Trainer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extend `moov.html` into a tablet-friendly trainer: home/connection screen, custom block sessions, predefined walk/run schedule, run screen.

**Architecture:** One HTML file. Pure logic (encoding, parsing, time formatting, schedule, timeline) lives in `<script id="logic">` and exposes `MoovLogic`. UI/Bluetooth lives in a second script. A Node test extracts the logic script and runs assertions with `node:test`.

**Tech Stack:** Vanilla HTML/CSS/JS, Web Bluetooth (FTMS), Screen Wake Lock, localStorage; Node `node:test` for tests.

**Spec:** `docs/2026-12-12-moov-trainer-design.md`

## Global Constraints
- Single HTML file, no dependencies, no build step.
- Speed range 1.0–14.0 km/h; duration 5 s – 4 h per block.
- Defaults: walk 5.0 km/h, run 8.0 km/h; warm-up/cool-down 5:00 walk.
- Speed is encoded with `Math.round(kmh * 100)`, uint16 LE, opcode 0x02.

## Review Focus
1. Treadmill Data with flag bit 0 = 1 (speed absent): `parseTreadmillSpeed` returns `null`, not garbage.
2. Corrupt or missing localStorage JSON: loaders return defaults and never throw.
3. Elapsed time beyond the session end: `timelineAt` returns `done: true` and clamps remaining values to 0.
4. Duration input like "1:5", "90", "abc" or "-1:00": `parseDuration` accepts "1:05"/"1:5"/"90" and returns `NaN` for invalid input.
5. Disconnect mid-session: the session stops and the UI returns Home (manual check).

---

### Task 1: Logic module + tests
**Files:** Modify `moov.html` (logic script); Create `tests/logic.test.mjs`
**Produces (`MoovLogic`):**
- `encodeSpeed(kmh: number) -> Uint8Array` (3 bytes)
- `parseTreadmillSpeed(dv: DataView) -> number|null`
- `parseControlResponse(dv: DataView) -> {requestOp, result, ok}|null`
- `formatDuration(sec) -> "m:ss"` (or "h:mm:ss" when ≥ 1 h); `parseDuration(str) -> number|NaN`
- `validateBlock({name, duration, speed}) -> {ok, block?, error?}`
- `buildStartToRun(walkKmh, runKmh) -> Array<{id, name, week, blocks}>` (30 sessions)
- `totalDuration(blocks) -> sec`; `timelineAt(blocks, elapsedSec) -> {index, blockElapsed, blockRemaining, totalRemaining, done}`

- [ ] Write the tests (encode 5.1 → [2, 0xFE, 0x01]; parse flags/speed; response 0x80; durations; validation bounds; 30 sessions with week 1 starting with a warm-up and ending with a cool-down, week 10 session 3 containing a 30:00 run; timeline boundaries).
- [ ] Run `node --test tests/` → FAIL.
- [ ] Implement.
- [ ] Run `node --test tests/` → PASS.

### Task 2: UI rewrite
**Files:** Modify `moov.html`
- [ ] Views: Home, Builder, Library (saved + predefined + speed settings), Run. Hash-free view switching via `showView(name)`.
- [ ] BLE: connect/disconnect, status badge, live speed via `parseTreadmillSpeed`, control-point responses logged via `parseControlResponse`.
- [ ] Runner: wall-clock timer (`Date.now()`, paused time excluded), 250 ms tick, sends speed on block change, Pause (0x08 0x02) / Resume (0x07 + speed), Stop (0x08 0x01), Wake Lock (re-acquired on visibilitychange).
- [ ] Storage: `moov.sessions`, `moov.settings`.
- [ ] Verify: `node --test tests/` passes; open the page in headless Chrome and check there are no console errors and the views switch without a treadmill.
