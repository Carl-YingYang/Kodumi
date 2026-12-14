/**
 * The ten environmental sections of SKYBOUND - a continuous vertical world
 * from the ground to the galaxy. 70 points == one section; 700 points ==
 * the full 7,000 m climb.
 *
 * Palettes are per-section sky gradients (top + horizon colors). Landmarks
 * are placed at world altitudes; the scene scrolls the world downward while
 * the balloon stays near screen center.
 */

export interface SectionPalette {
  /** Sky color near the top of the band. */
  top: string;
  /** Sky color near the bottom (horizon) of the band. */
  bottom: string;
  /** Ink/accent tint used by that band's landmark callout chip. */
  accent: string;
}

export interface LandmarkDef {
  id: string;
  label: string;
  /** Altitude in meters where the landmark "lives". */
  altitude: number;
  /** Achievement-style name shown when the player passes it. */
  title: string;
  /** One-time callout line when crossed. */
  callout: string;
  /** Sprite id from the art module (balloonArt/landmark grids). */
  sprite: string;
  /** Horizontal placement in the band, 0..1 (0 = far left). */
  x: number;
  /** Display size in px. */
  size: number;
}

export interface EnvironmentSection {
  index: number;
  /** Score threshold where this section begins. */
  scoreThreshold: number;
  /** Altitude threshold in meters. */
  altitudeThreshold: number;
  name: string;
  palette: SectionPalette;
  landmarkIds: string[];
}

export const SKY_SECTIONS: EnvironmentSection[] = [
  {
    index: 1,
    scoreThreshold: 0,
    altitudeThreshold: 0,
    name: 'Ground',
    palette: { top: '#8ED0F5', bottom: '#C8E8C9', accent: '#2BAE9C' },
    landmarkIds: ['ground', 'mountains', 'river'],
  },
  {
    index: 2,
    scoreThreshold: 70,
    altitudeThreshold: 700,
    name: 'Kites and Birds',
    palette: { top: '#7BC4F2', bottom: '#BFE3F7', accent: '#3FA9D9' },
    landmarkIds: ['kite', 'birds'],
  },
  {
    index: 3,
    scoreThreshold: 140,
    altitudeThreshold: 1400,
    name: 'Snow Peaks',
    palette: { top: '#79BCF0', bottom: '#DCEBF9', accent: '#79C7F2' },
    landmarkIds: ['snowpeaks', 'eagle'],
  },
  {
    index: 4,
    scoreThreshold: 210,
    altitudeThreshold: 2100,
    name: 'Rainbow Flight',
    palette: { top: '#8FCBEF', bottom: '#E3F2FB', accent: '#F086A4' },
    landmarkIds: ['rainbow', 'flock'],
  },
  {
    index: 5,
    scoreThreshold: 280,
    altitudeThreshold: 2800,
    name: 'Balloon Fleet',
    palette: { top: '#74B6EF', bottom: '#CFE9FA', accent: '#E9A23B' },
    landmarkIds: ['fleetballoon', 'clouds5'],
  },
  {
    index: 6,
    scoreThreshold: 350,
    altitudeThreshold: 3500,
    name: 'Jet Altitude',
    palette: { top: '#5FA3E8', bottom: '#B9D9F4', accent: '#3FA9D9' },
    landmarkIds: ['airplane', 'clouds6'],
  },
  {
    index: 7,
    scoreThreshold: 420,
    altitudeThreshold: 4200,
    name: 'Dusk',
    palette: { top: '#4A4A86', bottom: '#C86B98', accent: '#8E5BD9' },
    landmarkIds: ['weatherballoon', 'duskstars'],
  },
  {
    index: 8,
    scoreThreshold: 490,
    altitudeThreshold: 4900,
    name: 'Moonrise',
    palette: { top: '#232B57', bottom: '#4A4A86', accent: '#E9A23B' },
    landmarkIds: ['moon', 'shootingstar'],
  },
  {
    index: 9,
    scoreThreshold: 560,
    altitudeThreshold: 5600,
    name: 'Edge of Space',
    palette: { top: '#141B3D', bottom: '#232B57', accent: '#79C7F2' },
    landmarkIds: ['spacestation'],
  },
  {
    index: 10,
    scoreThreshold: 630,
    altitudeThreshold: 6300,
    name: 'Galaxy',
    palette: { top: '#0C0F2B', bottom: '#1A2048', accent: '#E9A23B' },
    landmarkIds: ['galaxy', 'secretstar'],
  },
];

/** All landmark definitions in one map, keyed by id. */
export const LANDMARKS: Record<string, LandmarkDef> = {
  ground: {
    id: 'ground',
    label: 'Riverside village',
    altitude: 0,
    title: 'Ground Explorer',
    callout: 'Liftoff! The village shrinks below you.',
    sprite: 'ground',
    x: 0.5,
    size: 420,
  },
  mountains: {
    id: 'mountains',
    label: 'Green mountains',
    altitude: 260,
    title: 'Ground Explorer',
    callout: 'Nalampasan mo na ang bundok!',
    sprite: 'mountains',
    x: 0.22,
    size: 300,
  },
  river: {
    id: 'river',
    label: 'Winding river',
    altitude: 120,
    title: 'Ground Explorer',
    callout: 'You passed the winding river!',
    sprite: 'river',
    x: 0.78,
    size: 220,
  },
  kite: {
    id: 'kite',
    label: 'Paper kite',
    altitude: 700,
    title: 'Kite Chaser',
    callout: 'You flew past the kite!',
    sprite: 'kite',
    x: 0.24,
    size: 130,
  },
  birds: {
    id: 'birds',
    label: 'Birds',
    altitude: 950,
    title: 'Kite Chaser',
    callout: 'A flock of birds says hello!',
    sprite: 'birds',
    x: 0.7,
    size: 150,
  },
  snowpeaks: {
    id: 'snowpeaks',
    label: 'Snow-capped peaks',
    altitude: 1400,
    title: "Eagle's Altitude",
    callout: 'Nalampasan mo na ang snow peaks!',
    sprite: 'snowpeaks',
    x: 0.18,
    size: 320,
  },
  eagle: {
    id: 'eagle',
    label: 'The great eagle',
    altitude: 1750,
    title: "Eagle's Altitude",
    callout: 'You passed the eagle!',
    sprite: 'eagle',
    x: 0.72,
    size: 150,
  },
  rainbow: {
    id: 'rainbow',
    label: 'Rainbow arc',
    altitude: 2100,
    title: 'Rainbow Rider',
    callout: 'You reached the rainbow!',
    sprite: 'rainbow',
    x: 0.3,
    size: 340,
  },
  flock: {
    id: 'flock',
    label: 'Bird flock',
    altitude: 2450,
    title: 'Rainbow Rider',
    callout: "You're flying above the clouds!",
    sprite: 'flock',
    x: 0.76,
    size: 130,
  },
  fleetballoon: {
    id: 'fleetballoon',
    label: 'Fellow balloon',
    altitude: 2800,
    title: 'Balloon Voyager',
    callout: 'Kumusta, fellow balloon!',
    sprite: 'fleetballoon',
    x: 0.68,
    size: 170,
  },
  clouds5: {
    id: 'clouds5',
    label: 'Tall cloud',
    altitude: 3100,
    title: 'Balloon Voyager',
    callout: 'You are above the cloud sea!',
    sprite: 'cloud',
    x: 0.2,
    size: 260,
  },
  airplane: {
    id: 'airplane',
    label: 'Passenger airplane',
    altitude: 3500,
    title: 'Sky Pilot',
    callout: 'You reached the airplane!',
    sprite: 'airplane',
    x: 0.28,
    size: 200,
  },
  clouds6: {
    id: 'clouds6',
    label: 'Wispy clouds',
    altitude: 3850,
    title: 'Sky Pilot',
    callout: 'Thin air - keep climbing!',
    sprite: 'cloudsmall',
    x: 0.75,
    size: 180,
  },
  weatherballoon: {
    id: 'weatherballoon',
    label: 'Weather balloon',
    altitude: 4200,
    title: 'Dusk Drifter',
    callout: 'A weather balloon drifts beside you.',
    sprite: 'weatherballoon',
    x: 0.7,
    size: 150,
  },
  duskstars: {
    id: 'duskstars',
    label: 'First evening stars',
    altitude: 4550,
    title: 'Dusk Drifter',
    callout: 'Unang bituin - the first stars appear!',
    sprite: 'duskstars',
    x: 0.3,
    size: 170,
  },
  moon: {
    id: 'moon',
    label: 'The moon',
    altitude: 4900,
    title: 'Moon Chaser',
    callout: 'You reached the moon!',
    sprite: 'moon',
    x: 0.24,
    size: 240,
  },
  shootingstar: {
    id: 'shootingstar',
    label: 'Shooting star',
    altitude: 5250,
    title: 'Moon Chaser',
    callout: 'Make a wish - shooting star!',
    sprite: 'shootingstar',
    x: 0.7,
    size: 160,
  },
  spacestation: {
    id: 'spacestation',
    label: 'Space station',
    altitude: 5600,
    title: 'Space Traveler',
    callout: 'Welcome to the edge of space!',
    sprite: 'spacestation',
    x: 0.62,
    size: 220,
  },
  galaxy: {
    id: 'galaxy',
    label: 'The galaxy',
    altitude: 6300,
    title: 'Galaxy Reacher',
    callout: 'You reached the galaxy!',
    sprite: 'galaxy',
    x: 0.42,
    size: 340,
  },
  secretstar: {
    id: 'secretstar',
    label: 'The golden star',
    altitude: 7000,
    title: 'Galaxy Reacher',
    callout: 'The sky was never the limit.',
    sprite: 'goldenstar',
    x: 0.62,
    size: 120,
  },
};

/** Section index for a score (0-based array index, clamped). */
export function sectionIndexForScore(score: number): number {
  const safe = Number.isFinite(score) ? Math.max(0, score) : 0;
  return Math.min(9, Math.floor(safe / 70));
}

/** Section object for a score. */
export function getEnvironmentForScore(score: number): EnvironmentSection {
  return SKY_SECTIONS[sectionIndexForScore(score)];
}

/** Ordered landmark ids a player crosses when going from aScore to bScore. */
export function landmarksBetween(previousScore: number, currentScore: number): LandmarkDef[] {
  const fromAlt = Math.max(0, previousScore) * 10;
  const toAlt = Math.max(0, currentScore) * 10;
  return Object.values(LANDMARKS)
    .filter((landmark) => landmark.altitude > fromAlt && landmark.altitude <= toAlt)
    .sort((a, b) => a.altitude - b.altitude);
}

/** The highest landmark id reached at a score (null when none). */
export function highestLandmarkForScore(score: number): LandmarkDef | null {
  const alt = Math.max(0, score) * 10;
  let best: LandmarkDef | null = null;
  for (const landmark of Object.values(LANDMARKS)) {
    if (landmark.altitude <= alt && (!best || landmark.altitude > best.altitude)) best = landmark;
  }
  return best;
}
