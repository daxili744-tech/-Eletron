# SDD ledger — plan: docs/superpowers/plans/2026-09-15-bridge-doctor.md

## Preflight

| Tasks/interfaces | Check | Result |
|---|---|---|
| Task1 schema/backend/frontend | nullable numeric fields, receivedAt and status variants shared | agree |
| Task1 backend/firmware | 115200 NDJSON,500ms frames, malformed setup lines ignored | agree |
| Task1 own tests/implementation | Infinity cannot be tested via JSON.stringify; literal1e400 specified | agree |
| Task1 own file paths | frontend starter is JSX and must be converted to TSX; runtime files preserved | agree |

Ruling: use the new workspace outputs/bridge-doctor as isolated staging, then copy to the user-created Desktop project — desktop editing tool is project-bound — if wrong, only local delivery location needs correction.
Ruling: use the provided poster for visual language, not literal webpage geometry — user explicitly said “参考” — if wrong, a layout revision is needed.

Task1: complete (commits 93b66df..40ba4f4, review clean after scoped fix review). Actual hardware verification remains unavailable without Leonardo.

Deferred minor: client bundle about 781 kB produces a nonblocking Vite warning; local first release retains chart/icon libraries. Final reviewer should triage.

Ruling: use Node native TypeScript type stripping for local dev/tests instead of tsx, and rewrite TS import extensions during production compilation — tsx fails in this Windows sandbox's os.userInfo lookup while native serialport works — if wrong, adjust runtime commands/Node requirement without changing sensor protocol.

Ruling: upgrade bundled Vite6.4.2/plugin-react5.0.4 to registry-verified Vite8.3.0/plugin-react6.1.1 — old esbuild directory resolution fails in this sandbox, including dependency optimization after native config loading — if wrong, frontend build-tool compatibility needs revision; user-facing TS/React/Vite stack remains unchanged.
