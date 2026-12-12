# Moov Trainer – Design

## Intent
Turn `moov.html` (Web Bluetooth FTMS treadmill controller) into a tablet-friendly training app.
Easiest route first: stay a browser app. Test on the laptop, then host on GitHub Pages for the tablet.

## Goals
- Home screen with connection status (disconnected / connecting / connected + device name), connect/disconnect, live speed, manual controls.
- Custom sessions: blocks of name + duration (mm:ss) + speed; reorder, delete, save by name (localStorage).
- Predefined sessions: 10-week, 3 sessions/week walk/run schedule in the start-to-run style (modelled, not an official copy). Walk and run speed are user settings (defaults 5.0 / 8.0 km/h). Each session gets a 5-min walk warm-up and cool-down.
- Run screen: live speed, current and next block, block and total time remaining, progress bar, Pause/Resume, Stop.

## Non-goals
- Native Android app (revisit only if the browser route fails).
- Accounts, sync, history/statistics.

## Constraints
- Single HTML file, no dependencies, no build step.
- Web Bluetooth needs a secure context (https, localhost, desktop file://).
- Speed range 1.0–14.0 km/h (from existing inputs; assumption about the treadmill).

## Approaches
1. **Browser app (picked)**: extend the existing page. No toolchain, works on the laptop today, GitHub Pages for the tablet. Risk: background throttling, mitigated by a wall-clock timer and Screen Wake Lock.
2. Native Android app: robust in the background, but needs a JDK and Android SDK install plus a rewrite.
3. WebView wrapper: still needs the Android toolchain, and Web Bluetooth isn't available in Android WebView.

## Decisions
- Timer is based on `Date.now()`, so a throttled tab can't stretch a block. Screen Wake Lock is held while a session runs.
- Pause sends FTMS Stop/Pause (0x08, 0x02) and Resume sends Start (0x07), then the block speed is re-sent. Unverified on the Moov: if the treadmill rejects pause, the app falls back to the walk speed while paused (timer stays frozen) and uses that fallback for the rest of the session.
- Fix: speed is converted with `Math.round(kmh * 100)` (before, 5.1 km/h was sent as 509).
- Control point responses (0x80) are parsed and logged, so rejected commands are visible in the console.
- On disconnect during a session, the session stops and the UI returns to Home with a disconnected status.

## Left to the builder
Visual styling, exact layout, and the exact interval numbers of the 10-week schedule (progressive: short run intervals in week 1 building to 30 minutes of continuous running in week 10).
