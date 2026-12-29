# Claude Motion

Two skills for Claude Code and Cursor. One plans a short motion film, the other checks your render against the plan. You render on your own machine, with Remotion or HyperFrames.

- **`motion-reconstruct`** turns your brief into `scene-plan.json`: every scene with its start, its end and its easing. It refuses a plan with a gap or an overlap, and then sets up the project.
- **`motion-check-render`** measures your render with ffmpeg: its length, and each hard cut the plan makes. It says which ones are off, and by how much.

Both work as they are, without a key and without an account.

## Install

**In Claude Code,** type this:

```text
/plugin marketplace add twentysixlabs/claude-motion
```

and then this:

```text
/plugin install motion-films@twentysixlabs
```

**In Cursor,** run this in a terminal, and then restart Cursor:

```bash
git clone https://github.com/twentysixlabs/claude-motion ~/.cursor/plugins/local/motion-films
```

For a whole team, an admin of your Cursor account can import this repository as a team marketplace instead.

Then ask your agent: "Plan a ten-second launch film for my app with Claude Motion, render it, and check it."

## Get the newest version

A new version does not come by itself. **For Claude Code,** run this in a terminal:

```bash
claude plugin marketplace update twentysixlabs
```

and then this:

```bash
claude plugin update motion-films@twentysixlabs
```

**For Cursor,** run this:

```bash
git -C ~/.cursor/plugins/local/motion-films pull
```

Then start Claude Code or Cursor again. In Claude Code, `/plugin` has a page Marketplaces, where you can turn on updates for `twentysixlabs`, and they come by themselves from then on.

## What you need

- To plan and render: Node, and Remotion or HyperFrames.
- To check a render: Node, `ffmpeg` and `ffprobe`.

## A key adds the Library

The plugin also knows the way to Claude Motion's Library: published films, broken down scene by scene by role, technique, transitions and easing. Your agent looks up there how others have timed a scene.

The Library needs a free key from claudemotion.com. While that address does not answer, the site is not open yet, and there is no key to be had. Until you have one, Claude Code lists the server `claude-motion` as not connected. Both skills work all the same.

Once you have a key, set it as `CLAUDE_MOTION_KEY` in the shell or the app you start Claude Code or Cursor from. It begins with `cm_mcp_`. Your agent then has 50 look-ups a day, counted in UTC. Each film's first scene shows its easing in full. The others show everything except their easing.

## What leaves your machine

Your plan, your project and your render stay with you. With a key, your agent sends us that key and what it asks the Library for.

## License

MIT. A question, or something that does not work: hello@burna.ai.
