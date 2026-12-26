# Fretboard CAM archive

[archive/fretboard-cam-v4.8.0](https://github.com/wdklassen-collab/usonian-guitar-company/tree/archive/fretboard-cam-v4.8.0) preserves the complete v4.8.0 checkout at `df6d4ba44a65b41ea3408809f4e44f33e006d40c`. The archive includes other test-site work. Extract only the relevant files for future development.

## Inspect the archived implementation

Run these commands from a repository checkout. They leave the current branch unchanged.

```sh
git fetch origin tag archive/fretboard-cam-v4.8.0
git worktree add --detach ../fretboard-v480 refs/tags/archive/fretboard-cam-v4.8.0
cd ../fretboard-v480
node --test tests/fretboard-mixed-units.test.mjs
```

The browser implementation lives in `public/fretboard-generator/index.html`. Its CAM controls are hidden in the archived page. The test harness calls the builders directly. The route in `app/fretboard-generator/route.ts` bundles this HTML.

## Functions and dependencies

- `buildSTL` creates a tapered radiused solid with optional through-width slots for Easel. Inset slots require a separate slot export. `saveSTL` handles the binary download.
- `buildRadiusNC`, `buildSlotsNC` and `buildOutlineNC` supply three separate operations to `saveNC` for UGS/GRBL. The archive contains the coordinate conventions, feeds and tool assumptions.
- All four builders use the browser's dimension parser, geometry and parameter functions. They share `ncParameters` and rely on DOM controls. The archive includes `radiusSag`, coordinate and header helpers, file naming, and browser download handling. These features have no separate package to install.

| Saved key | Meaning | Archived default |
| --- | --- | --- |
| ncDepth | Slot depth | 2 mm |
| outlineBit | Outline cutter diameter | 6.35 mm |
| radiusBit | Radius cutter diameter | 6.35 mm |
| ncCutter | Slot cutter diameter | 0.60 mm |
| ncRadius | Fretboard radius | 15 in |
| outlineDepth | Board thickness and outline depth | 6 mm |
| stlSlots | Include slots in STL | Enabled |

## Compatibility and future use

Version 4.9.0 keeps the existing browser storage key. It ignores retired settings when rendering and preserves unknown fields when updating an existing named design. New designs contain only the active settings.

For future Workshop integration, separate geometry, mesh generation, machining operations and controller output in the shared Rust backend. Compare against archived fixtures, check dimensions and simulate each operation before machine use. Historical tests establish software behavior only. Physical machining has not been verified here.
