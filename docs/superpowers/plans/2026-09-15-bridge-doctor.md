# Bridge Doctor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the complete local sensor dashboard and serial-to-WebSocket bridge approved by the user.

**Architecture:** A Node.js TypeScript backend reads Leonardo NDJSON telemetry and broadcasts validated frames. A React TypeScript Vite frontend proxies same-origin API and WebSocket requests and keeps 60 seconds of transient chart data. A companion Arduino sketch preserves the pin allocation and independent buzzer behavior.

**Tech Stack:** React, TypeScript, Vite, Node.js, serialport, ws, a React chart library, Node test runner/tsx.

**Spec:** `docs/superpowers/specs/2026-09-15-design.md`

## Global Constraints

- Only HC-SR04, ADXL345, KY-020, high-level active buzzer, and DHT11 are installed.
- Pins: KY-020 D4, buzzer IN D5, DHT11 DATA D6, HC-SR04 TRIG D8/ECHO D9, ADXL345 dedicated SDA/SCL.
- Serial baud 115200; frame every500ms; acceleration100ms; distance250ms; DHT11 2000ms; tilt debounce80ms.
- Backend default127.0.0.1:3001; Vite default5173; same-origin `/api` and `/ws` proxy; data stale after5000ms.
- UI palette #FF5BB4/#FFF8E7/#352C35; poster is a style reference, not a webpage to clone pixel-for-pixel; no institutional logos.
- No automatic simulated readings, no cloud publishing, no database, no hardware buzzer remote control, no false structural health rating.
- Existing validated sketch under the original workspace outputs remains untouched.
- Use apply_patch for authored files. Preserve bundled prototype build support while converting frontend JSX to TSX.
- New isolated staging project is under workspace outputs/bridge-doctor; copy deliverables into the user's manually created desktop bridge-doctor only after verification, without deleting user files.

## File structure and responsibilities

- root package.json: workspaces and install/dev/build/test commands; README.md: Chinese setup and troubleshooting; start.cmd: desktop-friendly startup after installation.
- shared/protocol.ts: types for nullable telemetry and device status, consumed by frontend/backend.
- backend/src/protocol.ts: validate and decode one bounded NDJSON line; backend/src/serial-manager.ts: connection lifecycle, bounded streaming parser, stale detection, intentional disconnect and retry; backend/src/server.ts: HTTP/API/WebSocket service and loopback/origin restrictions; backend/src/index.ts: startup/shutdown.
- backend/tests/protocol.test.ts and backend/tests/server.test.ts: real parsing and actual HTTP/WebSocket integration with an unavoidable fake serial adapter, not fake behavior assertions.
- frontend/src/main.tsx: React mount; App.tsx: page composition; hooks/useTelemetry.ts: websocket/API connection state; components/TrendChart.tsx: gaps and rolling plots; styles.css: poster-derived responsive styling; frontend/src/data.ts: tested format/history helpers.
- arduino/bridge_doctor/bridge_doctor.ino: hardware monitor with finite JSON numbers/null; docs/test-results.md: verification boundaries.

### Task 1: Deliver the complete local bridge monitoring feature

**Files:** All files above; remove replaced empty JSX starter files through apply_patch. Retain Worker/prepare-sites-build runtime support, but do not publish.

**Interfaces:**

```ts
export interface Telemetry {
  type: 'telemetry'; uptimeMs: number; tilted: boolean;
  distanceCm: number | null; temperatureC: number | null; humidityPercent: number | null;
  acceleration: {x:number|null;y:number|null;z:number|null};
  rollDeg: number|null; pitchDeg:number|null;
}
export interface ReceivedTelemetry extends Telemetry { receivedAt: number }
export interface DeviceStatus {
  connected: boolean; connecting: boolean; path: string|null;
  stale: boolean; lastReceivedAt:number|null; error:string|null;
}
export type ServerMessage = {type:'status';status:DeviceStatus}
  | {type:'telemetry';data:ReceivedTelemetry};
export function parseTelemetryLine(line:string): Telemetry|null;
```

HTTPGET /api/ports returns `{ports:[{path,manufacturer?,serialNumber?}]}`; GET /api/status returns DeviceStatus. POST /api/connect accepts `{path:string}`; POST /api/disconnect accepts emptyJSON. Respond with meaningful JSON errors and proper status codes. Validate requested paths against enumerated devices. WebSocket at /ws sends status and latest sample to new subscribers. Protect mutations/WS from unexpected Origin, while allowing the application's loopback development origins. Bound HTTP and serial input sizes. SerialManager exposes status/latest, subscribable status/telemetry changes, connect(path), disconnect(), shutdown(); use dependency injection for serial enumeration/creation and clocks to test hardware boundaries.

- [ ] Step1: Write red protocol/history tests and execute them before production implementations. Example actual assertions:

```ts
assert.equal(parseTelemetryLine('hello'), null);
assert.equal(parseTelemetryLine(JSON.stringify({...frame,tilted:'yes'})), null);
assert.equal(parseTelemetryLine(JSON.stringify({...frame,distanceCm:null}))?.distanceCm, null);
assert.equal(parseTelemetryLine(JSON.stringify({...frame,humidityPercent:Infinity})), null);
```

Because JSON.stringify(Infinity) becomes null, test that rule with a literal invalid number token such as `1e400`, not by stringifying Infinity. Initially absent production modules should yield expected red evidence; after minimal implementation, focused tests must pass. Test helpers against real computed results rather than source-string matches.

- [ ] Step2: Implement schema, serial lifecycle, bounded newline buffering, real HTTP/WebSocket service and tests. Feed chunks split across records, check only valid frames broadcast, malformed lines do not stop future good frames, no-device state remains offline, disconnect cancels retry, stale begins after5s and clears only on a valid fresh frame. Integration opens an actual temporary loopback server and actual ws client.

```ts
const socket = new WebSocket(`ws://127.0.0.1:${port}/ws`);
// Subscribe before feeding valid frame through the injected serial boundary.
assert.deepEqual((await nextTelemetry(socket)).data.acceleration, frame.acceleration);
assert.equal((await fetch(`${origin}/api/status`).then(r=>r.json())).connected, true);
```

- [ ] Step3: Implement the full TSX interface with dark-readable labels and the reference's pink square tags/fine borders. All data values are null/offline until real backend frames arrive. Selecting a port, refreshing, connecting and disconnecting works; button states prevent duplicate actions; readable errors never vanish silently. Reconnect websocket with bounded backoff, cancel on unmount and avoid duplicate connections in StrictMode. Use receivedAt for60-second rolling history. Render null gaps, never connect invalid segments. Display stale values as stale and do not call disconnected bridges safe. Use a suitable outlined icon library, not emoji/CSS representational art; trusted chart SVG generated by the chart library is functional data visualization. Do not use a decorative giant hero or the entire poster as UI. Supply favicon via a library/source asset.

- [ ] Step4: Create companion Arduino firmware from the original working logic. Its optional setup messages may be ignored by parser, but telemetry must be valid NDJSON. Null helper prints `null` for nonfinite/invalid samples. Both temperature/humidity must invalidate on failed DHT read. ADXL345 detection failure should not stop other sensors. Use ±2g for stationary tilt, document changing range if impacts exceed it. Keep independent KY020 debounce and high-level buzzer behavior. Clearly state sensor output polarity is adjustable. Do not wait forever for USB Serial.

- [ ] Step5: Add Chinese README with Node>=22.12, install (`npm install`), start (`npm run dev` or start.cmd), open http://localhost:5173, upload companion firmware, close Arduino serial monitor, choose COM. Explain chart units, tilt-only-static constraint, USB reconnect, null/error fields, DHT11 pullup and unavailableArduino compiler/real-device boundary. Root dev runs frontend and backend together, build runs both production builds, tests run backend and frontend helpers. Do not promise that only two read-only sensors certify bridge safety.

- [ ] Step6: Run focused tests during red/green, then all tests/typecheck/build/test:sites once at final verification. Commit only project code/docs, not node_modules/dist. Write implementation report with exact test evidence, commit identifiers, changed files and explicit hardware/browser verification limits. Controller handles actual visual QA and desktop copy, so do not edit desktop, run Sites skills/tools, publish, or spawn any subagents.

## Plan review

Single full-feature task intentionally keeps the schema and both consumers in one reviewable feature unit; backend parsing/lifecycle and frontend history helpers still have focused test cycles. Interfaces agree with spec. Frontend charts consume receivedAt and null fields produced by backend. JSON Infinity behavior is explicitly handled in the test plan. User's “继续” authorizes inline execution of the already-reviewed specification without another approval round.
