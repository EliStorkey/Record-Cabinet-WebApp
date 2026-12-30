import type { VinylLook, VinylPattern, VinylShape } from './api';

/** The patterns on offer, with what their two colours are called. */
export const PATTERNS: { id: VinylPattern; label: string; color: string; accent: string | null }[] = [
  { id: 'Solid', label: 'Solid', color: 'Record', accent: null },
  { id: 'Liquid', label: 'Liquid filled', color: 'Record', accent: 'Liquid' },
  { id: 'Splatter', label: 'Splatter', color: 'Record', accent: 'Splatter' },
  { id: 'Glitter', label: 'Glitter', color: 'Record', accent: 'Glitter' },
  { id: 'Swirl', label: 'Swirl', color: 'Record', accent: 'Swirl' },
  { id: 'Zoetrope', label: 'Zoetrope', color: 'Record', accent: 'Animation' },
];

export const SHAPES: { id: VinylShape; label: string }[] = [
  { id: 'Round', label: 'Round' },
  { id: 'Heart', label: 'Heart' },
];

export const SWATCHES: { name: string; hex: string }[] = [
  { name: 'Black', hex: '#15161b' },
  { name: 'Smoke', hex: '#6d717d' },
  { name: 'Silver', hex: '#c4c8d2' },
  { name: 'White', hex: '#f4f1ea' },
  { name: 'Gold', hex: '#d9a93b' },
  { name: 'Yellow', hex: '#f5d327' },
  { name: 'Orange', hex: '#f0702a' },
  { name: 'Red', hex: '#d42f36' },
  { name: 'Oxblood', hex: '#6e1a26' },
  { name: 'Pink', hex: '#f27fb2' },
  { name: 'Magenta', hex: '#c42a8d' },
  { name: 'Purple', hex: '#7442c8' },
  { name: 'Navy', hex: '#1f2f6b' },
  { name: 'Blue', hex: '#2f74e0' },
  { name: 'Sky', hex: '#7cc6f2' },
  { name: 'Teal', hex: '#15a39a' },
  { name: 'Green', hex: '#2fa352' },
  { name: 'Lime', hex: '#a9d93a' },
  { name: 'Brown', hex: '#7a4a2b' },
];

/** What the customiser starts from: plain black, with an accent that shows as soon as a pattern is picked. */
export const PLAIN: VinylLook = { pattern: 'Solid', shape: 'Round', color: '#15161b', accent: '#f0702a', labelColor: null };
