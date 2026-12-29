#!/usr/bin/env node
// Claude Motion's render check (motion-check-render): measures a local
// render with ffprobe and ffmpeg and compares it with its scene plan.
//
//   node check-render.mjs --plan scene-plan.json --render out.mp4 \
//     [--tolerance-ms 100] [--out render-check.json]
//
// Writes render-check.json and exits 0 when every check passed, 1 when one
// failed or the plan's timeline is broken, 2 when the render cannot be read, and
// 3 when none failed and a cut could not be told from a movement. Nothing
// leaves the machine.

import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** ffmpeg's scene-change score above which a frame counts as a cut, wherever it stands. */
const CUT_SCORE = 0.3;
/** A cut between two pictures on the same quiet background changes little of the picture: a
 * logo that goes scored 0.09, sixteen times what any other frame did. So where the plan has
 * a cut, a change counts from this score on, if it is so many times above every frame around. */
const QUIET_CUT_SCORE = 0.01;
const STANDS_OUT = 8;
const AROUND_MS = 500;

function args(argv) {
  const named = {};
  for (let at = 0; at < argv.length; at += 2) {
    const flag = argv[at];
    const value = argv[at + 1];
    if (!flag?.startsWith('--') || value === undefined)
      throw new Error(`Expected --flag value pairs; got "${flag ?? ''}"`);
    named[flag.slice(2)] = value;
  }
  if (!named.plan || !named.render)
    throw new Error('Pass --plan <scene-plan.json> and --render <file>');
  const tolerance = Number(named['tolerance-ms'] ?? 100);
  if (!Number.isFinite(tolerance) || tolerance < 0)
    throw new Error(
      `--tolerance-ms must be a number of ms; got "${named['tolerance-ms']}"`,
    );
  return {
    plan: named.plan,
    render: named.render,
    toleranceMs: tolerance,
    out: named.out ?? 'render-check.json',
  };
}

/** The plan's timeline problems: a gap, an overlap, or a film that does not run from 0 to its length. */
function timelineProblems(plan) {
  const problems = [];
  const scenes = plan.scenes;
  if (scenes[0] && scenes[0].startMs !== 0)
    problems.push({
      scenes: [1],
      reason: `starts at ${scenes[0].startMs} ms; a plan starts at 0`,
    });
  scenes.forEach((scene, index) => {
    if (scene.endMs <= scene.startMs)
      problems.push({
        scenes: [index + 1],
        reason: `ends at ${scene.endMs} ms, not after it starts at ${scene.startMs} ms`,
      });
    const next = scenes[index + 1];
    if (!next) return;
    if (next.startMs > scene.endMs)
      problems.push({
        scenes: [index + 1, index + 2],
        reason: `a gap from ${scene.endMs} ms to ${next.startMs} ms`,
      });
    if (next.startMs < scene.endMs)
      problems.push({
        scenes: [index + 1, index + 2],
        reason: `overlap from ${next.startMs} ms to ${scene.endMs} ms`,
      });
  });
  const last = scenes.at(-1);
  if (last && last.endMs !== plan.lengthMs)
    problems.push({
      scenes: [scenes.length],
      reason: `ends at ${last.endMs} ms; the plan is ${plan.lengthMs} ms long`,
    });
  return problems;
}

function readPlan(path) {
  const plan = JSON.parse(readFileSync(path, 'utf8'));
  if (
    !Array.isArray(plan.scenes) ||
    plan.scenes.length === 0 ||
    !Number.isInteger(plan.lengthMs)
  )
    throw new Error(
      `${path} is not a scene plan: it needs lengthMs and at least one scene`,
    );
  return plan;
}

/** The render's length in ms, or null when ffprobe cannot read it. */
function measuredLengthMs(render) {
  try {
    const seconds = execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'format=duration',
        '-of',
        'csv=p=0',
        render,
      ],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
    ).trim();
    const ms = Math.round(Number(seconds) * 1000);
    return Number.isFinite(ms) && ms > 0 ? ms : null;
  } catch {
    return null;
  }
}

/** How much of the picture each frame changes, or null when ffmpeg cannot read the render. */
function frameScores(render) {
  const run = spawnSync(
    'ffmpeg',
    [
      ...['-hide_banner', '-nostats', '-i', render, '-an', '-filter:v'],
      "select='gte(scene,0)',metadata=print:key=lavfi.scene_score:file=-",
      ...['-f', 'null', '-'],
    ],
    { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 },
  );
  if (run.status !== 0) return null;
  return [
    ...run.stdout.matchAll(
      /pts_time:([0-9.]+)\s+lavfi\.scene_score=([0-9.]+)/g,
    ),
  ].map(([, seconds, score]) => ({
    ms: Math.round(Number(seconds) * 1000),
    score: Number(score),
  }));
}

/** The frames where the picture changes at once, in ms. */
export const cutsIn = (frames) =>
  frames.filter(({ score }) => score > CUT_SCORE).map(({ ms }) => ms);

/** The change nearest to a planned cut, within the tolerance, that stands out from the
 * frames around it; null where none does. A fade or a move changes many frames alike. */
export function quietCutNear(frames, plannedMs, toleranceMs) {
  const standsOut = ({ ms, score }) =>
    score >= QUIET_CUT_SCORE &&
    frames.every(
      (other) =>
        other.ms === ms ||
        Math.abs(other.ms - ms) > AROUND_MS ||
        score >= other.score * STANDS_OUT,
    );
  const found = frames
    .filter(({ ms }) => Math.abs(ms - plannedMs) <= toleranceMs)
    .filter(standsOut)
    .sort((a, b) => b.score - a.score);
  return found[0]?.ms ?? null;
}

/** The first change after a still picture near a planned cut, where the change goes on. It is a
 * cut into a scene that moves at once, or the start of a fade or a wipe: how much each frame
 * changes is the same for both, so it is for a person to look at. Null where there is none. */
export function changeOutOfStillness(frames, plannedMs, toleranceMs) {
  const found = frames.find(
    ({ ms, score }) =>
      Math.abs(ms - plannedMs) <= toleranceMs &&
      score >= QUIET_CUT_SCORE &&
      frames.every(
        (other) =>
          other.ms >= ms ||
          ms - other.ms > AROUND_MS ||
          score >= other.score * STANDS_OUT,
      ),
  );
  return found?.ms ?? null;
}

/** The boundaries the plan makes a hard cut, by the scenes either side. */
function plannedCuts(plan) {
  return plan.scenes.slice(0, -1).flatMap((scene, index) => {
    const next = plan.scenes[index + 1];
    const hard = scene.exit === 'cut' || next.enter === 'cut';
    return hard
      ? [{ scenes: [index + 1, index + 2], plannedMs: scene.endMs }]
      : [];
  });
}

function main() {
  const options = args(process.argv.slice(2));
  const plan = readPlan(options.plan);
  const report = {
    render: options.render,
    plan: options.plan,
    toleranceMs: options.toleranceMs,
    status: 'passed',
    checks: [],
    unplannedCutsMs: [],
    timelineProblems: timelineProblems(plan),
  };
  const finish = (status, code) => {
    report.status = status;
    writeFileSync(options.out, `${JSON.stringify(report, null, 2)}\n`);
    process.stdout.write(`${options.out}: ${status}\n`);
    process.exit(code);
  };
  if (report.timelineProblems.length > 0) finish('plan-invalid', 1);

  const lengthMs = measuredLengthMs(options.render);
  const frames = lengthMs === null ? null : frameScores(options.render);
  if (lengthMs === null || frames === null) finish('unreadable', 2);
  const cuts = cutsIn(frames);

  report.checks.push({
    check: 'length',
    plannedMs: plan.lengthMs,
    measuredMs: lengthMs,
    passed: Math.abs(lengthMs - plan.lengthMs) <= options.toleranceMs,
  });
  const matched = new Set();
  for (const cut of plannedCuts(plan)) {
    const nearest = cuts
      .filter((ms) => !matched.has(ms))
      .reduce(
        (best, ms) =>
          best === null ||
          Math.abs(ms - cut.plannedMs) < Math.abs(best - cut.plannedMs)
            ? ms
            : best,
        null,
      );
    const isNear =
      nearest !== null &&
      Math.abs(nearest - cut.plannedMs) <= options.toleranceMs;
    if (isNear) matched.add(nearest);
    const measured = isNear
      ? nearest
      : quietCutNear(frames, cut.plannedMs, options.toleranceMs);
    const unclear =
      measured === null
        ? changeOutOfStillness(frames, cut.plannedMs, options.toleranceMs)
        : null;
    report.checks.push({
      check: 'cut',
      scenes: cut.scenes,
      plannedMs: cut.plannedMs,
      measuredMs: measured,
      nearestMs: measured ?? unclear ?? nearest,
      passed: measured !== null,
      ...(unclear === null ? {} : { unclear: true }),
    });
  }
  report.unplannedCutsMs = cuts.filter((ms) => !matched.has(ms));
  const open = report.checks.filter((check) => !check.passed);
  if (open.length === 0) finish('passed', 0);
  if (open.every((check) => check.unclear)) finish('unclear', 3);
  finish('failed', 1);
}

if (
  process.argv[1] &&
  realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
)
  main();
