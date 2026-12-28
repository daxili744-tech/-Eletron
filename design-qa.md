# Design QA / 2026-09-16

final result: passed

## Comparison target and evidence

Source: `reference poster` (642 × 1590 pixels). This is a print poster used for visual language, not a pixel-for-pixel webpage target. The approved adaptation is an interactive local sensor dashboard without institutional logos or promotional photography.

Implementation: http://127.0.0.1:5173, Codex in-app browser. Desktop viewport override 1440 × 1080; captured content 1425 × 1069 pixels. Mobile override 390 × 844; captured content 375 × 811 pixels. Browser content excludes scrollbar/non-content edges; no image rescaling or density matching was applied. These intentionally different print/web compositions were compared for typography, palette and square-label language, not exact geometric error.

Full-view comparison inputs included the source and `docs/screenshots/desktop-offline.png` together, then the source, revised viewport capture and `mobile-offline.png` together. Additional combined comparisons included `desktop-live-test.png` and `mobile-charts-test.png`, and `desktop-alarm-test.png`. The mobile header/cards and chart views provide readable focused evidence; the source's title and section tags are already readable at its native size, so no artificial detail crop was necessary.

## Required fidelity surfaces

- Fonts/typography: strong Chinese sans-serif title, compact uppercase annotations and distinct numeric readings preserve the poster's editorial hierarchy. Dark text replaces white-on-pink print copy for dashboard legibility. Header, title and labels wrap cleanly in the captured mobile view; no clipping observed.
- Spacing/layout: thin borders, square panels, numbered pink section tags and restrained spacing retain the engineering-file feel. Desktop uses a four-card overview and two plots; mobile stacks controls and plots and retains a two-card overview. Captured controls, readings and chart tooltip fit their regions.
- Colors/tokens: bright pink, cream and dark text match the approved palette. Pink highlights the primary connection action and tilt alarm; stale/offline states have explicit text, not color alone. No decorative gradient/photo approximation was introduced.
- Assets: consistent Phosphor library icons are crisp and aligned. Poster logos, people and bridge photography are intentionally not part of the approved utility dashboard; they were not replaced with improvised illustrations.
- Copy/content: “桥梁医生·问诊记” and engineering/medical-file labels are coherent. The interface explicitly distinguishes missing, old and live readings; static-angle and teaching-only limitations prevent false bridge-safety conclusions.

No actionable P0/P1/P2 visual mismatch found in the compared states. This is a style adaptation, not a claim of exact poster reproduction.

## Interactions and state checks

Only the USB hardware adapter was substituted by a clearly named `COM_QA` test fixture outside the delivered project. The actual serial parser, HTTP service, WebSocket and frontend ran unchanged.

- Refresh and connect operated through visible UI controls. Valid frames displayed 35.6 cm, 27.0 °C, 58.0%, all acceleration axes, roll and pitch, and actual plotted lines (`desktop-live-test.png`).
- A tilted frame produced “检测到倾倒” and the bright alarm panel (`desktop-alarm-test.png`, `mobile-alarm-test.png`).
- Missing distance/temperature/humidity displayed “—” and the missing-data explanation (`desktop-missing-test.png`).
- Stale detection displayed “已过期” and warned old readings cannot represent the current model (`desktop-stale-test.png`).
- Disconnect returned the status to offline; actual backend status confirmed connected=false/path=null.
- Mobile plot scrolling and tooltip were inspected (`mobile-charts-test.png`). Browser console error/warning queries returned empty lists after loaded checks.

The fixture was stopped, production desktop API/WEB restarted, viewport override reset and page reloaded. The retained final preview has actual enumerated ports, no QA readings and offline/empty status.

## Comparison history and residual gaps

The initial full-page screenshot had capture/stitching artifacts at the bottom. Normal viewport captures replaced it before judging layout; no production visual change was made. The first normalized comparison found no P0/P1/P2 defect, so no visual fix iteration was required. The earlier permission-blocked record in `docs/design-qa.md` is superseded by this in-app browser check; no direct Playwright CLI/browser was used.

Browser zoom shortcuts did not establish a measurable 200% text state; `desktop-zoom-test.png` is not proof of text-scaling verification. Exact 200% text scaling, exhaustive keyboard/screen-reader testing, physical sensors, USB unplug/replug and hardware buzzer remain unverified. These are disclosed test gaps, not claimed successes. No physical Leonardo was available, and no firmware was uploaded.

## Handoff checklist

- Keep the local production preview available.
- Upload the companion JSON sketch, close Arduino Serial Monitor and select the actual Leonardo COM port.
- Verify all sensors and the KY-020-controlled hardware buzzer on the real model.
- Optional follow-up: full accessibility/text-scaling audit and bundle splitting.
