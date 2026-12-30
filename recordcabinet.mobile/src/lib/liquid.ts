/**
 * Simulates the liquid in a half-full record, held upright like a picture. The body of the liquid
 * swings like a damped pendulum towards wherever gravity points, and waves run along its surface.
 * Lengths are in the drawing's units, where the record is 100 across. Angles are in radians,
 * clockwise on screen from pointing right, so π/2 is down. Runs on the UI thread.
 */

export type LiquidState = {
  /** Which way the liquid has settled, and how fast that is changing. */
  angle: number;
  speed: number;
  /** The surface's height above level at evenly spaced points, and how fast each is moving. */
  height: number[];
  rise: number[];
  /** Air bubbles, as offsets from the middle of the record on screen. */
  bubbles: { x: number; y: number; r: number }[];
};

/** Which way things fall on screen (y is down), in m/s². */
export type Pull = { x: number; y: number };

const POINTS = 25;
const REACH = 54;
const SPACING = (REACH * 2) / (POINTS - 1);
const STANDARD_GRAVITY = 9.81;

/** In metres. Half a disc swings like a pendulum 1.18 radii long, and a 12-inch record is 15 cm in radius. */
const PENDULUM_LENGTH = 0.18;
/** Drag between the liquid and its shell, which also carries it round with the record. */
const DRAG = 2;
/** Wave speed at full gravity. Waves slow down as the record is laid flat. */
const WAVE_SPEED = 95;
const WAVE_DAMPING = 1.7;
/** How strongly liquid piles up against the shell when the body of it is thrown sideways. */
const WALL_PUSH = 16;
const MAX_WAVE = 11;
const STEP = 1 / 120;
const BUBBLE_SPEED = 16;

export function createLiquid(): LiquidState {
  return {
    angle: Math.PI / 2,
    speed: 0,
    height: Array(POINTS).fill(0),
    rise: Array(POINTS).fill(0),
    bubbles: [
      { x: -24, y: 14, r: 1.7 },
      { x: -11, y: 36, r: 2.5 },
      { x: 9, y: 27, r: 1.2 },
      { x: 22, y: 22, r: 2.1 },
      { x: 30, y: 9, r: 1.4 },
    ],
  };
}

function substep(liquid: LiquidState, pull: Pull, spin: number, dt: number) {
  'worklet';
  const strength = Math.min(Math.hypot(pull.x, pull.y), STANDARD_GRAVITY * 3);
  const towards = strength > 0 ? Math.atan2(pull.y, pull.x) : liquid.angle;
  const swing =
    (strength / PENDULUM_LENGTH) * Math.sin(towards - liquid.angle) - DRAG * (liquid.speed - spin);
  liquid.speed += swing * dt;
  liquid.angle += liquid.speed * dt;

  const { height, rise } = liquid;
  const last = POINTS - 1;
  // A little surface tension keeps ripples moving even when the record is flat
  const stiffness = (WAVE_SPEED / SPACING) ** 2 * (0.05 + strength / STANDARD_GRAVITY);
  for (let i = 0; i <= last; i++) {
    // The ends reflect, as the shell does
    const left = height[i === 0 ? 0 : i - 1];
    const right = height[i === last ? last : i + 1];
    rise[i] += (Math.min(stiffness, 0.8 / (dt * dt)) * (left + right - 2 * height[i]) - WAVE_DAMPING * rise[i]) * dt;
  }
  rise[0] += swing * WALL_PUSH * dt;
  rise[last] -= swing * WALL_PUSH * dt;

  let total = 0;
  for (let i = 0; i <= last; i++) {
    height[i] += rise[i] * dt;
    total += height[i];
  }
  // Liquid that rises in one place has to come from another
  const average = total / POINTS;
  for (let i = 0; i <= last; i++) {
    const h = height[i] - average;
    height[i] = Math.max(-MAX_WAVE, Math.min(MAX_WAVE, h));
    if (height[i] !== h) rise[i] = 0;
  }
}

/** Moves the liquid on by `seconds`, while the record turns at `spin` radians a second. */
export function stepLiquid(liquid: LiquidState, pull: Pull, spin: number, seconds: number) {
  'worklet';
  // After a pause, carry on from where it was instead of catching up
  const steps = Math.max(1, Math.round(Math.min(seconds, 0.05) / STEP));
  for (let i = 0; i < steps; i++) substep(liquid, pull, spin, STEP);

  const dt = steps * STEP;
  const downX = Math.cos(liquid.angle);
  const downY = Math.sin(liquid.angle);
  const strength = Math.min(1.5, Math.hypot(pull.x, pull.y) / STANDARD_GRAVITY);
  const turn = liquid.speed * dt;
  for (const bubble of liquid.bubbles) {
    // Bubbles are carried round with the liquid, and big ones rise faster
    const rise = BUBBLE_SPEED * strength * (bubble.r / 2) * dt;
    const x = bubble.x - bubble.y * turn - downX * rise;
    const y = bubble.y + bubble.x * turn - downY * rise;
    bubble.x = x;
    bubble.y = y;
    const across = -x * downY + y * downX;
    const depth = x * downX + y * downY;
    // A bubble that reaches the surface or the shell pops, and another starts at the bottom
    if (depth < bubble.r || Math.hypot(x, y) > 47) {
      const side = Math.max(-26, Math.min(26, -across * 0.8 + bubble.r * 5 - 9));
      const deep = Math.sqrt(44 * 44 - side * side);
      bubble.x = downX * deep - downY * side;
      bubble.y = downY * deep + downX * side;
    }
  }
}

const round = (value: number) => {
  'worklet';
  return Math.round(value * 100) / 100;
};

/** How far below the middle the level surface sits, for 64 directions of "down" within the shape. */
export type Levels = number[];

/** Finds the levels that keep the same amount of liquid whichever way up the shape is. */
export function findLevels(inside: (x: number, y: number) => boolean): Levels {
  const points: [number, number][] = [];
  for (let x = -53; x <= 53; x += 2) for (let y = -53; y <= 53; y += 2) if (inside(x, y)) points.push([x, y]);
  return Array.from({ length: 64 }, (_, i) => {
    const angle = (i / 64) * 2 * Math.PI;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const depths = Float64Array.from(points, ([x, y]) => x * cos + y * sin).sort();
    return depths[Math.floor(depths.length / 2)];
  });
}

/** The outline of the liquid, drawn on a record that has turned by `turned`. */
export function liquidPath(liquid: LiquidState, turned: number, levels: Levels) {
  'worklet';
  const angle = liquid.angle - turned;
  const downX = Math.cos(angle);
  const downY = Math.sin(angle);
  const place = (((angle / (2 * Math.PI)) % 1) + 1) * 64;
  const before = Math.floor(place);
  const level = levels[before % 64] + (levels[(before + 1) % 64] - levels[before % 64]) * (place - before);

  const at = (across: number, depth: number) =>
    `${round(50 + downX * depth - downY * across)} ${round(50 + downY * depth + downX * across)}`;
  let path = `M${at(-REACH, level - liquid.height[0])}`;
  // Curves through the midpoints make the surface smooth
  for (let i = 1; i < POINTS - 1; i++) {
    const across = -REACH + i * SPACING;
    const depth = level - liquid.height[i];
    const nextDepth = level - liquid.height[i + 1];
    path += `Q${at(across, depth)} ${at(across + SPACING / 2, (depth + nextDepth) / 2)}`;
  }
  return `${path}L${at(REACH, level - liquid.height[POINTS - 1])}L${at(REACH, 80)}L${at(-REACH, 80)}Z`;
}

export function bubblesPath(liquid: LiquidState, turned: number) {
  'worklet';
  const cos = Math.cos(-turned);
  const sin = Math.sin(-turned);
  let path = '';
  for (const { x, y, r } of liquid.bubbles) {
    path += `M${round(50 + x * cos - y * sin - r)} ${round(50 + x * sin + y * cos)}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
  }
  return path;
}
