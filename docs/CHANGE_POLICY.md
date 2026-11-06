# Change and verification policy

For every meaningful code change:

1. State the user-visible goal and affected domain boundary.
2. Inspect relevant existing code, tests and dependencies before changing it.
3. Keep changes focused; avoid broad rewrites and unverified dependency swaps.
4. Add or update tests for behaviour and failure cases.
5. Run formatting, lint, typecheck, unit tests and production build where configured.
6. For UI/3D changes, perform real browser acceptance at relevant desktop/mobile sizes and record what was actually tested.
7. Update implementation status, roadmap and changelog.
8. Record blockers and unverified acceptance separately; never turn an attempted check into a pass.
9. Review third-party licence/provenance before copying source or assets.
10. Never describe concept geometry as construction-ready.

If a verification tool is unavailable, document that limitation explicitly.