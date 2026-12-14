import type { RarityTier } from '../types';

/**
 * Original SKYBOUND rarity tiers (wind and flight theme). Points and altitude
 * are fixed by the game rules; the visual identity (colors + intensity) drives
 * the reveal and ascent animation.
 */

export interface RarityTierVisual {
  key: RarityTier;
  label: string;
  points: number;
  altitudeGained: number;
  /** Badge colors - distinct per tier, readable on both palettes. */
  color: string;
  softColor: string;
  /** Ascent animation intensity 0..1 (drives duration, flame size, shake). */
  intensity: number;
  /** Short flavor line shown under the tier badge. */
  flavor: string;
}

export const RARITY_TIERS: Record<RarityTier, RarityTierVisual> = {
  feather: {
    key: 'feather',
    label: 'Feather',
    points: 10,
    altitudeGained: 100,
    color: '#79C7F2',
    softColor: '#DDF1FD',
    intensity: 0.25,
    flavor: 'A gentle lift on the morning breeze.',
  },
  kite: {
    key: 'kite',
    label: 'Kite',
    points: 30,
    altitudeGained: 300,
    color: '#3FA9D9',
    softColor: '#D2EDFB',
    intensity: 0.45,
    flavor: 'The burner hums and the rope tightens.',
  },
  gust: {
    key: 'gust',
    label: 'Gust',
    points: 60,
    altitudeGained: 600,
    color: '#2BAE9C',
    softColor: '#D3F4EF',
    intensity: 0.65,
    flavor: 'Sandbags away! The balloon leaps upward.',
  },
  jetstream: {
    key: 'jetstream',
    label: 'Jetstream',
    points: 85,
    altitudeGained: 850,
    color: '#8E5BD9',
    softColor: '#E9DCFA',
    intensity: 0.85,
    flavor: 'You caught a river of wind. Hold on!',
  },
  starbound: {
    key: 'starbound',
    label: 'Starbound',
    points: 100,
    altitudeGained: 1000,
    color: '#E9A23B',
    softColor: '#FBEFD6',
    intensity: 1,
    flavor: 'A legendary updraft - the stars are watching.',
  },
};

/** Visual + copy for a zero-point round. */
export const NO_LIFT = {
  key: 'no-lift' as const,
  label: 'No Lift',
  color: '#8A93A6',
  softColor: '#E7EAF0',
  flavor: 'The burner puffs but the balloon stays put.',
};

/** Points -> tier mapping (single source of truth for grading). */
export function tierForPoints(points: number): RarityTier | null {
  switch (points) {
    case 10:
      return 'feather';
    case 30:
      return 'kite';
    case 60:
      return 'gust';
    case 85:
      return 'jetstream';
    case 100:
      return 'starbound';
    default:
      return null;
  }
}
