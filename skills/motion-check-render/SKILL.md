---
name: motion-check-render
description: >
  Check a local render against its scene-plan.json: its length, and each
  hard cut the plan makes, within a tolerance (100 ms by default). Writes
  render-check.json with every check passed or failed, planned and measured.
  Use after rendering a Claude Motion plan with Remotion or HyperFrames.
  Needs ffmpeg and ffprobe; nothing leaves the machine.
---

# Check a render against its plan

The check measures the render on the member's machine and compares it with the plan. It needs `node`, `ffmpeg` and `ffprobe` on the PATH. If `ffprobe -version` fails, tell the member to install ffmpeg, and stop.

## Run it

```bash
node <this skill's folder>/scripts/check-render.mjs \
  --plan scene-plan.json --render out.mp4 \
  [--tolerance-ms 100] [--out render-check.json]
```

## What it checks

- **Length:** `ffprobe` reads the render's duration. It passes within the tolerance of the plan's `lengthMs`.
- **Cuts:** ffmpeg's scene-change filter finds the frames where the picture changes at once. Each boundary the plan makes a hard cut (the scene before exits with `cut`, or the scene after enters with `cut`) passes when a measured change falls within the tolerance of its time. On a quiet background a cut changes only a little of the picture, so there a small change counts too, when it stands far above the frames around it.
  - When the scene after the cut moves from its first frame, as a window that springs open does, the check cannot tell the cut from the start of a fade. It then says `unclear` for that cut, and `nearestMs` is where the change begins.
  - A fade, slide or other transition has no single frame to measure, so it is not checked as a cut.
  - A measured change the plan does not ask for is listed under `unplannedCutsMs`. It is reported for the member to judge, not counted as a failure.
- **The plan itself:** a gap, an overlap, or a timeline that does not run from 0 to `lengthMs` is reported under `timelineProblems` as `plan-invalid`, before anything is measured.

## What it writes

`render-check.json` holds:

- `status`: `passed`, `failed`, `unclear`, `plan-invalid` or `unreadable`. `unclear` means that nothing failed and that at least one cut could not be told from a movement;
- `checks`: one entry per check, each with `plannedMs`, `measuredMs` and `passed` (a cut also names its two scenes and the nearest change measured, and has `unclear: true` where the check could not tell);
- `unplannedCutsMs` and `timelineProblems`.

The exit code is 0 when every check passed, 1 when one failed or the plan is invalid, 2 when ffprobe or ffmpeg cannot read the render, and 3 when the status is `unclear`.

## Report it

Show the member each failed check with its planned and measured times. Say which scene to change, or whether the plan was wrong. For a cut that is `unclear`, look at the frame before `nearestMs` and the one at it: when the old scene is gone at once, it is a cut, and you say so and that you looked. Do not change a film to make the check pass. A render reported `unreadable` has no measurements: ask for the file again, or for the render's log. Never report it as passed.
