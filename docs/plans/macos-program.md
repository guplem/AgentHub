# A program for macOS (#182)

1. Targets `macos-arm64` and `macos-x64` in `scripts/lib/build-args.ts`, their asset names, and the ad hoc signature.
2. Paths on a Mac: compare without case and in one Unicode form.
3. The `macos` job of the unit tests, in the `needs` of `check`.

## Gaps

- What the runners and a Mac do. `.github/workflows/macos-facts.yml` asks real Macs. It leaves this branch before the merge.
- Runner names. Apple chips: `macos-latest` (macOS 26). Intel: `macos-15-intel` or `macos-26-intel`, until autumn 2027.
- Bun 1.4.0 and older signed a Mac program wrongly. The CI uses 1.4.4.
