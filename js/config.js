// Global game configuration
export const GAME_NAME = 'FORTRUSH';
export const APP_ID = 'fortrush-br-threejs-v1';
export const MAX_PLAYERS = 40;          // lobby size (humans + bots)
export const MATCHMAKING_WAIT = 12;     // seconds to wait for humans before bot-fill
export const MAP_SIZE = 1000;           // world units (meters), map spans -500..500
export const HALF = MAP_SIZE / 2;
export const TILE = 4;                  // build grid tile size
export const WALL_H = 3.2;              // build grid height
export const BUS_HEIGHT = 190;
export const GRAVITY = 26;

export const RARITY = [
  { name: 'Common', color: '#8a9298', dark: '#5f666b', glow: 0xb4bcc2 },
  { name: 'Uncommon', color: '#5dbb2d', dark: '#3a7d17', glow: 0x6aff3a },
  { name: 'Rare', color: '#3a9fe8', dark: '#1d5ea1', glow: 0x40b8ff },
  { name: 'Epic', color: '#b145e9', dark: '#6c1f9a', glow: 0xc455ff },
  { name: 'Legendary', color: '#e9892f', dark: '#a8521a', glow: 0xffa040 },
];

export const AMMO = {
  light: { name: 'Light Bullets', color: '#9ad1ff' },
  medium: { name: 'Medium Bullets', color: '#9cff9c' },
  heavy: { name: 'Heavy Bullets', color: '#ff9c9c' },
  shells: { name: 'Shells', color: '#ffd27a' },
  rockets: { name: 'Rockets', color: '#ff7aff' },
};

// dmg per rarity index (0..4); rof = shots/sec
export const WEAPONS = {
  pickaxe: { name: 'Harvesting Tool', kind: 'melee', dmg: [30], bdmg: 75, rof: 2.0, range: 3.0 },
  ar: { name: 'Assault Rifle', kind: 'gun', type: 'Assault Rifle', ammo: 'medium', dmg: [37, 39, 41, 44, 46], rof: 6.5, mag: 40, reload: [1.9, 1.8, 1.7, 1.65, 1.6], spread: 0.016, aimSpread: 0.004, range: 350, auto: true, head: 1.75 },
  scar: { name: 'SCAR', kind: 'gun', type: 'Assault Rifle', ammo: 'medium', dmg: [41, 42, 43, 45, 47], rof: 6.5, mag: 40, reload: [1.6, 1.55, 1.5, 1.45, 1.4], spread: 0.013, aimSpread: 0.003, range: 350, auto: true, head: 1.75 },
  pump: { name: 'Pump Shotgun', kind: 'gun', type: 'Shotgun', ammo: 'shells', dmg: [100, 108, 115, 122, 130], rof: 1.0, mag: 8, reload: [3.2, 3.1, 2.9, 2.8, 2.6], spread: 0.06, aimSpread: 0.045, range: 55, pellets: 10, auto: false, head: 2.0 },
  smg: { name: 'Tactical SMG', kind: 'gun', type: 'SMG', ammo: 'light', dmg: [21, 22, 24, 25, 26], rof: 13, mag: 45, reload: [1.6, 1.5, 1.45, 1.4, 1.3], spread: 0.028, aimSpread: 0.016, range: 150, auto: true, head: 1.75 },
  pistol: { name: 'Pistol', kind: 'gun', type: 'Pistol', ammo: 'light', dmg: [30, 31, 33, 34, 36], rof: 8, mag: 24, reload: [1.0, 0.95, 0.9, 0.9, 0.85], spread: 0.018, aimSpread: 0.006, range: 180, auto: false, head: 2.0 },
  sniper: { name: 'Bolt-Action Sniper', kind: 'gun', type: 'Sniper Rifle', ammo: 'heavy', dmg: [125, 132, 138, 145, 152], rof: 0.55, mag: 3, reload: [2.2, 2.1, 2.0, 1.95, 1.9], spread: 0.04, aimSpread: 0.0, range: 900, auto: false, head: 2.5, scope: true },
  zapotron: { name: 'Zapotron', kind: 'gun', type: 'Sniper Rifle', ammo: 'heavy', dmg: [240, 240, 240, 240, 240], rof: 0.75, mag: 3, reload: [2, 2, 2, 2, 2], spread: 0.03, aimSpread: 0.0, range: 900, auto: false, head: 2.0, scope: true },
};
// Weapons that can drop with rarity range [min,max]
export const LOOT_WEAPONS = [
  ['ar', 0, 2, 6], ['scar', 3, 4, 1.4], ['pump', 1, 2, 5], ['smg', 0, 2, 4], ['pistol', 0, 2, 4], ['sniper', 2, 4, 1.6], ['zapotron', 4, 4, 0.15],
];

export const CONSUMABLES = {
  bandage: { name: 'Bandages', heal: 15, max: 75, time: 3.5, stack: 15, give: 5, rarity: 0, kind: 'heal' },
  medkit: { name: 'Med Kit', heal: 100, max: 100, time: 10, stack: 3, give: 1, rarity: 1, kind: 'heal' },
  minishield: { name: 'Small Shield Potion', shield: 25, max: 50, time: 2, stack: 10, give: 3, rarity: 1, kind: 'shield' },
  shield: { name: 'Shield Potion', shield: 50, max: 100, time: 5, stack: 3, give: 1, rarity: 2, kind: 'shield' },
};

export const MATS = ['wood', 'stone', 'metal'];
export const MAT_HP = { wood: 150, stone: 300, metal: 500 };
export const MAT_BUILD_TIME = { wood: 0.35, stone: 0.6, metal: 0.9 };

// POIs mapped from the island layout (normalized 0..1 coords, image space)
export const POIS = [
  { name: 'Junk Junction', u: 0.19, v: 0.11, kind: 'junk', r: 30 },
  { name: 'Haunted Hills', u: 0.15, v: 0.23, kind: 'haunted', r: 32 },
  { name: 'Pleasant Park', u: 0.28, v: 0.31, kind: 'suburb', r: 46 },
  { name: 'Snobby Shores', u: 0.09, v: 0.45, kind: 'villa', r: 36 },
  { name: 'Loot Lake', u: 0.42, v: 0.36, kind: 'lake', r: 60 },
  { name: 'Anarchy Acres', u: 0.53, v: 0.21, kind: 'farm', r: 44 },
  { name: 'Wailing Woods', u: 0.80, v: 0.27, kind: 'woods', r: 60 },
  { name: 'Tomato Town', u: 0.66, v: 0.34, kind: 'town', r: 30 },
  { name: 'Lonely Lodge', u: 0.88, v: 0.42, kind: 'lodge', r: 32 },
  { name: 'Dusty Depot', u: 0.58, v: 0.47, kind: 'depot', r: 36 },
  { name: 'Tilted Towers', u: 0.36, v: 0.49, kind: 'city', r: 46 },
  { name: 'Retail Row', u: 0.74, v: 0.53, kind: 'retail', r: 40 },
  { name: 'Greasy Grove', u: 0.22, v: 0.61, kind: 'town', r: 38 },
  { name: 'Shifty Shafts', u: 0.36, v: 0.66, kind: 'mine', r: 34 },
  { name: 'Salty Springs', u: 0.56, v: 0.63, kind: 'suburb', r: 34 },
  { name: 'Fatal Fields', u: 0.60, v: 0.76, kind: 'farm', r: 44 },
  { name: 'Moisty Mire', u: 0.83, v: 0.79, kind: 'swamp', r: 54 },
  { name: 'Flush Factory', u: 0.37, v: 0.88, kind: 'factory', r: 36 },
  { name: 'Frosty Peak', u: 0.84, v: 0.12, kind: 'snow', r: 34 },
];
// Schneegebiet (Biom) im Nordosten der Insel: Zentrum in UV-Koordinaten, Radius in Metern
export const SNOW = { u: 0.83, v: 0.13, r: 150 };
export const uvToWorld = (u, v) => [(u - 0.5) * MAP_SIZE, (v - 0.5) * MAP_SIZE];
export const worldToUV = (x, z) => [x / MAP_SIZE + 0.5, z / MAP_SIZE + 0.5];

// Storm phases: [waitSec, shrinkSec, radiusFactor, damage/s]
export const STORM_PHASES = [
  [90, 50, 0.48, 1],
  [50, 35, 0.27, 1],
  [40, 30, 0.14, 2],
  [30, 25, 0.07, 5],
  [25, 20, 0.032, 8],
  [20, 18, 0.01, 10],
  [15, 15, 0.0, 10],
];

export const SKINS = [
  { name: 'Jonesy', top: 0x3d4a2a, pants: 0x8a6a46, skin: 0xe0ac7e, hair: 0x3a2a1a, helmet: 0x4b5a32, accent: 0xb0c050 },
  { name: 'Ramirez', top: 0x2f5e3a, pants: 0x7a7a5a, skin: 0xc68a5a, hair: 0xb25a2a, helmet: null, accent: 0x40c0e0 },
  { name: 'Headhunter', top: 0x5a4030, pants: 0x3a3a2a, skin: 0xf0c090, hair: 0xd0a040, helmet: null, accent: 0xe08040 },
  { name: 'Spitfire', top: 0x2a2a30, pants: 0x50463a, skin: 0x9a6a4a, hair: 0x101010, helmet: 0x303034, accent: 0xff5040 },
  { name: 'Wildcat', top: 0x7a2a2a, pants: 0x2a3a5a, skin: 0xe8b890, hair: 0x6a3a1a, helmet: null, accent: 0xffd040 },
  { name: 'Renegade', top: 0x8a1a2a, pants: 0x1a1a2a, skin: 0xf2c8a0, hair: 0x2a1a10, helmet: null, accent: 0xff3050 },
  { name: 'Raven', top: 0x1a1a24, pants: 0x14141c, skin: 0x3a3a50, hair: 0x101018, helmet: 0x20202a, accent: 0x9050ff },
  { name: 'Skull', top: 0x101014, pants: 0x101014, skin: 0xeeeeee, hair: 0x101010, helmet: null, accent: 0xffffff },
];

export const BOT_NAMES = ['Cheese10128', 'Eziob42', 'xXSlayerXx', 'NoScope_Nils', 'TurboTom', 'Lama_Lord', 'BuildGod99', 'PeelyFan', 'Kevin_der_Cube', 'Sweaty_Sven', 'BotBernd', 'DropTilted', 'CrankKing', 'PumpPapa', 'MoistyMax', 'ShieldSusi', 'Dusty_Dan', 'RetailRita', 'LootLarsi', 'FloppaFX', 'ChugJug_Chris', 'Hannah_Hops', 'RampRusher', '90sNoob', 'TacoTina', 'StormChaser', 'BoxFighter', 'Toni_TTV', 'Jaeger_17', 'MiaMats', 'Gleiter_Gerd', 'Pickaxe_Paul', 'ZapZoe', 'Bushcamper', 'SniperSeb', 'Klaus_Kegel', 'Wall_Willi', 'Leni_Legend', 'Bandage_Ben', 'ConeQueen', 'NoobMaster', 'Fritz_Fire', 'Ole_Ole', 'Jana_Jump', 'Marvin_Med'];
