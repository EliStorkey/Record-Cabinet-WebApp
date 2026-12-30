import { memo } from 'react';
import Svg, { Circle, ClipPath, Defs, G, Path, RadialGradient, Stop } from 'react-native-svg';

import type { VinylLook } from '@/lib/api';

/** Frames around a zoetrope disc. Turning it by exactly one frame at a time makes the drawings move. */
export const ZOETROPE_FRAMES = 16;

const LABEL_R = 19;
const GROOVE_RADII = [47, 42, 37, 32, 27, 22.5];

/** Repeatable random numbers, so a record's splatter looks the same every time. */
function random(seed: number) {
  let state = (seed * 2654435761 + 1) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const n = (value: number) => value.toFixed(2);
const at = (radius: number, angle: number) => [50 + radius * Math.sin(angle), 50 - radius * Math.cos(angle)] as const;
const dot = (x: number, y: number, r: number) =>
  `M${n(x - r)} ${n(y)}a${n(r)} ${n(r)} 0 1 0 ${n(r * 2)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-r * 2)} 0Z`;

/** Drops flung outwards from the middle, each with a tail pointing back to it. */
function splatter(seed: number) {
  const next = random(seed);
  let path = '';
  for (let i = 0; i < 95; i++) {
    const angle = next() * 2 * Math.PI;
    const radius = 20 + 30 * Math.sqrt(next());
    const size = 0.35 + 2.1 * next() ** 3;
    const [x, y] = at(radius, angle);
    path += dot(x, y, size);
    if (next() < 0.55) {
      const tail = size * (2 + next() * 6);
      const [tipX, tipY] = at(Math.max(LABEL_R, radius - tail), angle);
      const [dx, dy] = [Math.cos(angle) * size, Math.sin(angle) * size];
      path += `M${n(x - dx)} ${n(y - dy)}L${n(tipX)} ${n(tipY)}L${n(x + dx)} ${n(y + dy)}Z`;
    }
  }
  return path;
}

/** Small diamonds, split into layers that are drawn at different strengths. */
function glitter(seed: number) {
  const next = random(seed);
  const layers = ['', '', ''];
  for (let i = 0; i < 640; i++) {
    const [x, y] = at(LABEL_R + 30.5 * Math.sqrt(next()), next() * 2 * Math.PI);
    const w = 0.35 + next() * 0.75;
    const h = 0.35 + next() * 0.75;
    layers[i % 3] += `M${n(x - w)} ${n(y)}L${n(x)} ${n(y - h)}L${n(x + w)} ${n(y)}L${n(x)} ${n(y + h)}Z`;
  }
  return layers;
}

/** Curved arms from the label to the edge. */
function swirl() {
  const ARMS = 5;
  const STEPS = 22;
  let path = '';
  for (let arm = 0; arm < ARMS; arm++) {
    const start = (arm / ARMS) * 2 * Math.PI;
    const edge = (offset: number) =>
      Array.from({ length: STEPS + 1 }, (_, i) => {
        const [x, y] = at(LABEL_R - 1 + (i / STEPS) * 32, start + offset + (i / STEPS) * 2.3);
        return `${n(x)} ${n(y)}`;
      });
    path += `M${edge(0).join('L')}L${edge(Math.PI / ARMS).reverse().join('L')}Z`;
  }
  return path;
}

/** Three rings of drawings, each one frame further on than its neighbour. */
function zoetrope() {
  const rings = ['', '', ''];
  for (let i = 0; i < ZOETROPE_FRAMES; i++) {
    const angle = (i / ZOETROPE_FRAMES) * 2 * Math.PI;
    const phase = (i / ZOETROPE_FRAMES) * 2 * Math.PI;

    // Outside: balls that bounce twice a loop
    const [ballX, ballY] = at(39.5 + 6.5 * Math.abs(Math.sin(phase)), angle);
    rings[0] += dot(ballX, ballY, 2.8);

    // Middle: stars that grow and turn
    const [starX, starY] = at(32.5, angle);
    const size = 3.4 + 1.6 * Math.cos(phase);
    rings[1] +=
      'M' +
      Array.from({ length: 8 }, (_, p) => {
        const a = angle + phase / 4 + (p * Math.PI) / 4;
        const r = p % 2 ? size * 0.5 : size;
        return `${n(starX + r * Math.sin(a))} ${n(starY - r * Math.cos(a))}`;
      }).join('L') +
      'Z';

    // Inside: dots that swell against the stars
    const [dotX, dotY] = at(24, angle);
    rings[2] += dot(dotX, dotY, 1.7 - 0.9 * Math.cos(phase));
  }
  return rings;
}

const SWIRL = swirl();
const ZOETROPE = zoetrope();

function Pattern({ look, seed }: { look: VinylLook; seed: number }) {
  switch (look.pattern) {
    case 'Splatter':
      return <Path d={splatter(seed)} fill={look.accent} />;
    case 'Glitter':
      return glitter(seed).map((d, i) => (
        <Path key={i} d={d} fill={i === 2 ? '#ffffff' : look.accent} opacity={[1, 0.6, 0.75][i]} />
      ));
    case 'Swirl':
      return <Path d={SWIRL} fill={look.accent} />;
    case 'Zoetrope':
      return ZOETROPE.map((d, i) => <Path key={i} d={d} fill={look.accent} opacity={i === 1 ? 0.75 : 1} />);
    default:
      return null;
  }
}

/** A custom record without its label. The seed decides where splatter and glitter fall. */
export const VinylArt = memo(function VinylArt({ look, size, seed }: { look: VinylLook; size: number; seed: number }) {
  const liquid = look.pattern === 'Liquid';
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <ClipPath id="disc">
          <Circle cx={50} cy={50} r={49.5} />
        </ClipPath>
      </Defs>
      {/* A liquid-filled record is see-through, so the liquid beneath it shows */}
      <Circle cx={50} cy={50} r={49.5} fill={look.color} fillOpacity={liquid ? 0.12 : 1} />
      <G clipPath="url(#disc)">
        <Pattern look={look} seed={seed} />
      </G>
      {liquid && <Circle cx={50} cy={50} r={47.5} fill="none" stroke={look.color} strokeWidth={4} />}
      {/* One dark and one light line per groove show up on any colour */}
      {GROOVE_RADII.map((r) => (
        <G key={r} fill="none" strokeWidth={0.35}>
          <Circle cx={50} cy={50} r={r} stroke="#000" strokeOpacity={0.28} />
          <Circle cx={50} cy={50} r={r - 0.4} stroke="#fff" strokeOpacity={0.16} />
        </G>
      ))}
      <Circle cx={50} cy={50} r={49.5} fill="none" stroke="#fff" strokeOpacity={0.18} strokeWidth={0.6} />
    </Svg>
  );
});

/** The liquid inside a liquid-filled record. It stays level while the record turns around it. */
export const LiquidArt = memo(function LiquidArt({ color, size }: { color: string; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <ClipPath id="shell">
          <Circle cx={50} cy={50} r={48} />
        </ClipPath>
        <RadialGradient id="depth" cx="50" cy="42" r="56" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#fff" stopOpacity={0.12} />
          <Stop offset="1" stopColor="#000" stopOpacity={0.25} />
        </RadialGradient>
      </Defs>
      <Circle cx={50} cy={50} r={49} fill="#1b1d23" />
      <G clipPath="url(#shell)">
        {[color, 'url(#depth)'].map((fill) => (
          <G key={fill} fill={fill}>
            <Path d="M0 43C10 35 18 37 27 43S42 51 52 44S70 33 80 40S94 47 100 41V100H0Z" />
            <Path d={dot(27, 25, 5.5) + dot(38, 16, 2.6) + dot(70, 21, 4) + dot(61, 12, 1.7) + dot(80, 29, 2)} />
          </G>
        ))}
        {/* Air bubbles */}
        <Path d={dot(22, 62, 2.2) + dot(34, 80, 3) + dot(72, 73, 2.6) + dot(83, 58, 1.6) + dot(58, 87, 1.5)} fill="#fff" opacity={0.35} />
      </G>
    </Svg>
  );
});
