import { memo, useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import Svg, { ClipPath, Defs, G, Path } from 'react-native-svg';

import type { VinylLook, VinylShape } from '@/lib/api';

/** Frames around a zoetrope disc. Turning it by exactly one frame at a time makes the drawings move. */
const ZOETROPE_FRAMES = 16;
const ZOETROPE_FRAME_MS = 100;

const LABEL_R = 19;
/** Silent bands between tracks, where the grooves pause. */
const TRACK_GAPS = [42.6, 37.4, 31.2, 26.1];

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

/** A heart around the middle of the record, leaving room for the label below its notch. */
function heart() {
  const points = Array.from({ length: 90 }, (_, i) => {
    const t = (i / 90) * 2 * Math.PI;
    const x = 16 * Math.sin(t) ** 3;
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    return `${n(50 + x * 3.05)} ${n(50 - (y + 2) * 3.05)}`;
  });
  return `M${points.join('L')}Z`;
}

export const OUTLINES: Record<VinylShape, string> = { Round: dot(50, 50, 49.5), Heart: heart() };

/** Fine rings from the outer edge to the smooth part by the label. */
function grooves() {
  // Every third groove is a little brighter, as uneven music makes them on a real record
  const shades = ['', ''];
  let i = 0;
  for (let r = 48; r > 21.5; r -= 0.5) {
    if (TRACK_GAPS.some((gap) => Math.abs(gap - r) < 0.45)) continue;
    shades[i++ % 3 ? 0 : 1] += dot(50, 50, r);
  }
  return shades;
}

const GROOVES = grooves();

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
        const [x, y] = at(LABEL_R - 1 + (i / STEPS) * 35, start + offset + (i / STEPS) * 2.3);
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
      return <Zoetrope color={look.accent} />;
    default:
      return null;
  }
}

function Zoetrope({ color }: { color: string }) {
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    let timer: ReturnType<typeof setInterval> | undefined;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (reduced || cancelled) return;
      timer = setInterval(() => setFrame((f) => (f + 1) % ZOETROPE_FRAMES), ZOETROPE_FRAME_MS);
    });
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  return (
    <G transform={`rotate(${(frame * 360) / ZOETROPE_FRAMES} 50 50)`}>
      {ZOETROPE.map((d, i) => (
        <Path key={i} d={d} fill={color} opacity={i === 1 ? 0.75 : 1} />
      ))}
    </G>
  );
}

/** The grooves and edge that go on top of every record. */
export const Pressing = memo(function Pressing({ shape }: { shape: VinylShape }) {
  return (
    <>
      {/* Dark lines show up on coloured vinyl and light ones on black */}
      <G clipPath={`url(#${shape})`} fill="none" strokeWidth={0.16}>
        <Path d={GROOVES[0]} stroke="#000" strokeOpacity={0.32} />
        <Path d={GROOVES[0]} stroke="#fff" strokeOpacity={0.09} />
        <Path d={GROOVES[1]} stroke="#fff" strokeOpacity={0.2} />
      </G>
      <Path d={OUTLINES[shape]} fill="none" stroke="#fff" strokeOpacity={0.18} strokeWidth={0.6} />
    </>
  );
});

export function ShapeClip({ shape }: { shape: VinylShape }) {
  return (
    <Defs>
      <ClipPath id={shape}>
        <Path d={OUTLINES[shape]} />
      </ClipPath>
    </Defs>
  );
}

/** A record without its label. The seed decides where splatter and glitter fall. */
export const VinylArt = memo(function VinylArt({ look, size, seed }: { look: VinylLook; size: number; seed: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100" style={{ overflow: 'visible' }}>
      <ShapeClip shape={look.shape} />
      <Path d={OUTLINES[look.shape]} fill={look.color} />
      <G clipPath={`url(#${look.shape})`}>
        <Pattern look={look} seed={seed} />
      </G>
      <Pressing shape={look.shape} />
    </Svg>
  );
});
