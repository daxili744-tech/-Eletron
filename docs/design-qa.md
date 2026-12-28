# Design QA

Historical result: blocked — browser automation consent had not been received. Superseded on 2026-09-16 by the completed Codex in-app browser comparison in ../design-qa.md; latest final result: passed.

The local frontend and actual backend start successfully at http://127.0.0.1:5173. The Vite proxy returns the real serial port list and offline device status. No Leonardo is present in the enumerated ports; no port was opened or firmware uploaded.

The design adapts the supplied poster's bright pink, cream background, square labels and engineering-file typography into a responsive monitoring dashboard. It does not reproduce institutional logos or the poster's tall print layout. Source review alone does not establish visual fidelity.

Desktop/mobile screenshots, 200% text sizing, console checks and full UI interactions remain unverified. A separate permission request was sent for an isolated Playwright browser. Test-only scripts in the workspace simulate only the USB boundary and are not included in the shipped application. When permission is granted, capture and compare desktop and mobile screens, exercise connect/disconnect, tilt alarm, missing/stale readings and verify no horizontal overflow.

Software compilation and automated test results are recorded separately in test-results.md. They do not substitute for browser QA or real hardware validation.
