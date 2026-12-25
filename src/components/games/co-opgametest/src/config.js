export const APP_ID = 'wayfarer-road-game/alpha-02';
export const DIRECTORY_ROOM_ID = 'wayfarer-public-room-directory-v1';
export const MAX_PLAYERS = 2;
export const LEVELS = Array.from({ length: 10 }, (_, index) => ({
  id: index + 1,
  name: index === 0 ? 'The Long Road' : `Level ${index + 1}`,
  description: index === 0 ? 'A quiet road through the woods.' : 'Not available in this prototype.',
  unlocked: index === 0,
  playable: index === 0
}));

export const RANDOM_NAMES = [
  'MossyFox', 'QuietComet', 'NightOwl', 'BlueLantern', 'DustyPine',
  'CloudRunner', 'LittleOrbit', 'AmberTrail', 'SilverMoth', 'LostCompass',
  'CedarGhost', 'PaperMoon', 'SoftStatic', 'RavenRadio', 'NorthStar'
];

export function randomName() {
  return `${RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)]}${Math.floor(10 + Math.random() * 90)}`;
}

export function randomRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  return Array.from({ length: 6 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}
