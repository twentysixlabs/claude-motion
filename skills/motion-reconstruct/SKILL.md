---
name: motion-reconstruct
description: >
  Plan a short motion film as scene-plan.json from a brief or from scenes in
  the Claude Motion Library, then scaffold it in Remotion or HyperFrames on
  the member's own machine. Use when the member wants to make a launch film,
  product demo, social clip, sting or data animation, or to rebuild the
  timing and easing of a Library scene. Refuses a plan whose scenes leave a
  gap or overlap. Renders nothing remotely.
---

# Plan a motion film, then scaffold it

You write one file, `scene-plan.json`, and then the project that renders it. The render runs on the member's machine with their own tools. Claude Motion stores no footage and renders nothing.

## 1. Find references (optional)

The Library needs a key. Without one the `claude-motion` MCP server does not connect (401), and nothing is broken: go on to step 2 with curves of your own. In your report, say that the curves are yours and that a free key would add references from the Library. Do not write that a token was rejected, or that one has to be updated: there is none.

With the `claude-motion` MCP server connected, look at how published films do what the member wants:

- `search_scenes`: filter by `category`, `role`, `technique` or `easing`, or search with `q`.
- `get_film`: a film with its scenes in order.
- `get_scene`: one scene.
- `list_easings`: curves by family (`linear`, `ease-in`, `ease-out`, `ease-in-out`, `overshoot`, `spring`).

Each film's first scene is its open sample and shows its easing curves to everyone. Any other scene may answer `detail: { locked: 'pro' }`: its curves are not open to everyone. Say what `nextStep` says, and offer nothing it does not. Never fill a locked scene's curves with a guess presented as the film's. Choose your own curve and say that it is yours.

While the Library has no films, every tool answers `library: 'not open yet'` with a `message`. Tell the member what it says, and go on to step 2 without a reference.

A key has 50 look-ups a day. When a tool answers that today's calls are used, do not ask again: each further call is refused until midnight UTC. Go on with the curves you have found, or with curves of your own. Tell the member that the day's look-ups are used, when they renew in the member's own time, and which curves come from the Library and which are yours. `search_scenes` and `get_film` already hold each open scene in full, so a `get_scene` after them is a look-up for nothing.

Every Library breakdown says whether a person has reviewed it (`reviewStatus`: `ai-annotated` or `reviewed`). Tell the member when a reference is AI-annotated.

A scene is a reference for timing, structure and easing. Do not copy any film's footage, music, voice or brand.

## 2. Write scene-plan.json

The plan must validate against `plan.schema.json`, which sits beside this file. In short:

- `title`, `renderer` (`remotion` or `hyperframes`), `fps`, `width`, `height` and `lengthMs`.
- `scenes`, in order. Each scene has:
  - its `role` and `technique`;
  - how it enters and exits (`enter`, `exit`);
  - `startMs` and `endMs`;
  - at least one easing (`property`, `curve`, `durationMs`).
- A curve is `{ "type": "cubic-bezier", "points": [x1, y1, x2, y2] }`, with both x values between 0 and 1, or `{ "type": "spring", "name", "stiffness", "damping", "mass" }`.
- `basedOn` holds the Library scene id when a scene rebuilds one.
- `note` says in a sentence what happens on screen.

Use only the values the schema lists for role, technique, enter, exit and renderer.

## 3. Check the timeline, and refuse a broken one

A plan is one continuous film. Before writing any code, check:

- the first scene starts at 0;
- each scene ends after it starts;
- each scene starts exactly where the one before it ends;
- the last scene ends at `lengthMs`.

If any check fails, stop. Tell the member which scenes and which times, for example "scenes 2 and 3: a gap from 4000 ms to 4500 ms". Fix the plan with them before going on.

## 4. Scaffold the render

Ask which tool the member uses if the plan does not say. Run the tool's `--help` first and follow the installed version where it differs from this skill.

**Remotion.**

- One `<Composition>` with the plan's `fps`, `width` and `height`, and `durationInFrames = Math.round(lengthMs / 1000 * fps)`.
- Each scene a `<Sequence from={Math.round(startMs / 1000 * fps)} durationInFrames={...}>`.
- A cubic-bezier curve is `interpolate(frame, [0, frames], [from, to], { easing: Easing.bezier(x1, y1, x2, y2), extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })`.
- A spring is `spring({ frame, fps, config: { stiffness, damping, mass }, durationInFrames })`.
- Render with `npx remotion render <entry-point> <composition-id> out.mp4`, always naming the composition id. `npx remotion compositions` lists the ids.

**HyperFrames.**

- An HTML composition whose clips start and last as the plan's scenes do, with each easing applied to its property.
- Render with `npx hyperframes render --output out.mp4` from the project directory, or `-c <composition.html>` for one file.
- `npx hyperframes timeline --json` prints the clips' starts and durations; compare them with the plan before rendering.

## 5. Check the render

Run the `motion-check-render` skill on `out.mp4` with this plan.
