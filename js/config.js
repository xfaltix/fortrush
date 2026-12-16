// Global game configuration
export const GAME_NAME = 'PANDORANITE';
export const APP_ID = 'fortrush-br-threejs-v1';
// Adresse des Ranglisten-Servers (siehe server/ANLEITUNG.md), z. B. 'https://fortrush.deinname.workers.dev'. Leer = Rangliste nur im Browser.
export const RANKED_API = '';
export const MAX_PLAYERS = 40;          // lobby size (humans + bots)
export const MATCHMAKING_WAIT = 12;     // seconds to wait for humans before bot-fill
export const MAP_SIZE = 1000;           // world units (meters), map spans -500..500
export const HALF = MAP_SIZE / 2;
export const TILE = 4;                  // build grid tile size
export const WALL_H = 3.2;              // build grid height
export const BUS_HEIGHT = 190;
export const GRAVITY = 26;

export const RARITY = [
  { name: 'Common', color: '#B1B8C0', dark: '#737B84', glow: 0xD5DCE4 },
  { name: 'Uncommon', color: '#5ACB32', dark: '#34851C', glow: 0x72FF3D },
  { name: 'Rare', color: '#1689F5', dark: '#0755B5', glow: 0x39A9FF },
  { name: 'Epic', color: '#A02BE8', dark: '#6415A0', glow: 0xC34BFF },
  { name: 'Legendary', color: '#EFA52B', dark: '#A96512', glow: 0xFFC247 },
  { name: 'Mythic', color: '#F5D442', dark: '#A98516', glow: 0xFFE766 },
  { name: 'Exotic', color: '#35D9CF', dark: '#168C91', glow: 0x55FFF0 },
];

export const AMMO = {
  light: { name: 'Light Bullets', color: '#E5C84A' },
  medium: { name: 'Medium Bullets', color: '#D9A441' },
  heavy: { name: 'Heavy Bullets', color: '#D8C6A0' },
  shells: { name: 'Shells', color: '#D96B32' },
  rockets: { name: 'Rockets', color: '#E5E5E5' },
};

// dmg per rarity index (0..4); rof = shots/sec
export const WEAPONS = {
  pickaxe: { name: 'Harvesting Tool', kind: 'melee', dmg: [30], bdmg: 75, rof: 2.0, range: 3.0 },
  ar: { name: 'Assault Rifle', kind: 'gun', type: 'Assault Rifle', ammo: 'medium', dmg: [37, 39, 41, 44, 46], rof: 6.5, mag: 40, reload: [1.9, 1.8, 1.7, 1.65, 1.6], spread: 0.016, aimSpread: 0.004, range: 350, auto: true, head: 1.75 },
  scar: { name: 'Striker Rifle', kind: 'gun', type: 'Assault Rifle', ammo: 'medium', dmg: [41, 42, 43, 45, 47], rof: 6.5, mag: 40, reload: [1.6, 1.55, 1.5, 1.45, 1.4], spread: 0.013, aimSpread: 0.003, range: 350, auto: true, head: 1.75 },
  pump: { name: 'Pump Shotgun', kind: 'gun', type: 'Shotgun', ammo: 'shells', dmg: [100, 108, 115, 122, 130], rof: 0.8, mag: 8, reload: [3.2, 3.1, 2.9, 2.8, 2.6], spread: 0.06, aimSpread: 0.045, range: 55, pellets: 10, auto: false, head: 2.0 },
  tac: { name: 'Tactical Shotgun', kind: 'gun', type: 'Shotgun', ammo: 'shells', dmg: [67, 70, 74, 78, 82], rof: 1.6, mag: 8, reload: [4.6, 4.4, 4.2, 4.0, 3.8], shells: true, spread: 0.07, aimSpread: 0.052, range: 50, pellets: 10, auto: true, head: 1.75, kick: 0.6 },
  smg: { name: 'Tactical SMG', kind: 'gun', type: 'SMG', ammo: 'light', dmg: [21, 22, 24, 25, 26], rof: 13, mag: 45, reload: [1.6, 1.5, 1.45, 1.4, 1.3], spread: 0.028, aimSpread: 0.016, range: 150, auto: true, head: 1.75 },
  pistol: { name: 'Pistol', kind: 'gun', type: 'Pistol', ammo: 'light', dmg: [30, 31, 33, 34, 36], rof: 8, mag: 24, reload: [1.0, 0.95, 0.9, 0.9, 0.85], spread: 0.018, aimSpread: 0.006, range: 180, auto: false, head: 2.0 },
  sniper: { name: 'Bolt-Action Sniper', kind: 'gun', type: 'Sniper Rifle', ammo: 'heavy', dmg: [125, 132, 138, 145, 152], rof: 0.55, mag: 3, reload: [2.2, 2.1, 2.0, 1.95, 1.9], spread: 0.04, aimSpread: 0.0, range: 900, auto: false, head: 2.5, scope: true },
  zapotron: { name: 'Reaper-Action Sniper', kind: 'gun', type: 'Sniper Rifle', ammo: 'heavy', dmg: [240, 240, 240, 240, 240], rof: 0.75, mag: 3, reload: [2, 2, 2, 2, 2], spread: 0.03, aimSpread: 0.0, range: 900, auto: false, head: 2.0, scope: true },
  knockback: { name: 'Knock-back Pistol', kind: 'gun', type: 'Pistol', ammo: 'light', dmg: [84, 90, 95, 100, 105], rof: 1.0, mag: 1, reload: [2.4, 2.3, 2.2, 2.1, 2.0], spread: 0.045, aimSpread: 0.03, range: 40, pellets: 7, auto: false, head: 1.5, knockSelf: 15, knockTarget: 12, kick: 1 },
  ak47: { name: 'Heavy Assault Rifle', kind: 'gun', type: 'Assault Rifle', ammo: 'medium', dmg: [50, 52, 54, 56, 58], rof: 4.2, mag: 25, reload: [2.6, 2.5, 2.4, 2.3, 2.2], spread: 0.018, aimSpread: 0.003, range: 380, auto: true, head: 1.75, kick: 0.6 },
  famas: { name: 'Burst Assault Rifle', kind: 'gun', type: 'Assault Rifle', ammo: 'medium', dmg: [30, 31, 33, 35, 37], rof: 2.1, burst: 3, burstDelay: 0.075, mag: 30, reload: [2.2, 2.1, 2.0, 1.9, 1.8], spread: 0.012, aimSpread: 0.003, range: 350, auto: true, head: 1.75 },
};
export const RARITY_WEIGHT = [30, 28, 20, 8, 2];
// Weapons that can drop with rarity range [min,max]
export const LOOT_WEAPONS = [
  ['ar', 0, 2, 6], ['scar', 3, 4, 1.4], ['pump', 0, 2, 7], ['tac', 0, 2, 3.5], ['smg', 0, 2, 4], ['pistol', 0, 2, 4], ['sniper', 2, 4, 1.6], ['zapotron', 4, 4, 0.06], ['knockback', 0, 1, 2], ['ak47', 2, 4, 2.2], ['famas', 0, 4, 3],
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
  { name: 'Scrap Station', u: 0.19, v: 0.11, kind: 'junk', r: 38 },
  { name: 'Cursed Cliffs', u: 0.15, v: 0.23, kind: 'haunted', r: 40 },
  { name: 'Sunny Estates', u: 0.28, v: 0.31, kind: 'suburb', r: 46 },
  { name: 'Fancy Shores', u: 0.09, v: 0.45, kind: 'villa', r: 44 },
  { name: 'Crystal Lake', u: 0.42, v: 0.36, kind: 'lake', r: 60 },
  { name: 'Outlaw Acres', u: 0.53, v: 0.21, kind: 'farm', r: 44 },
  { name: 'Whispering Woods', u: 0.80, v: 0.27, kind: 'woods', r: 60 },
  { name: 'Tomato Village', u: 0.66, v: 0.34, kind: 'town', r: 38 },
  { name: 'Solitary Lodge', u: 0.88, v: 0.42, kind: 'lodge', r: 38 },
  { name: 'Dusty Warehouse', u: 0.58, v: 0.47, kind: 'depot', r: 46 },
  { name: 'Uptown Towers', u: 0.36, v: 0.49, kind: 'city', r: 52 },
  { name: 'Market Row', u: 0.74, v: 0.53, kind: 'retail', r: 46 },
  { name: 'Greasy Gardens', u: 0.22, v: 0.61, kind: 'town', r: 44 },
  { name: 'Rocky Shafts', u: 0.36, v: 0.66, kind: 'mine', r: 38 },
  { name: 'Salty Springside', u: 0.56, v: 0.63, kind: 'suburb', r: 42 },
  { name: 'Fallen Fields', u: 0.60, v: 0.76, kind: 'farm', r: 44 },
  { name: 'Misty Marsh', u: 0.83, v: 0.79, kind: 'swamp', r: 54 },
  { name: 'Flushworks Factory', u: 0.37, v: 0.88, kind: 'factory', r: 46 },
  { name: 'Frosty Peak', u: 0.84, v: 0.12, kind: 'snow', r: 40 },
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

// rar: 0 Common … 4 Legendary. from: 'start' = von Anfang an, 'shop' = Item Shop (price in Bucks), 'pass' = Battle Pass.
// base + style: andere Farbe einer vorhandenen Figur (h = Farbton drehen, s = Sättigung, v = Helligkeit, t/m = einfärben).
export const SKINS = [
  { name: 'Jacksy', top: 0x3d4a2a, pants: 0x8a6a46, skin: 0xe0ac7e, hair: 0x3a2a1a, helmet: 0x4b5a32, accent: 0xb0c050, rar: 1, from: 'start' },
  { name: 'Ramiry', top: 0x2f5e3a, pants: 0x7a7a5a, skin: 0xc68a5a, hair: 0xb25a2a, helmet: null, accent: 0x40c0e0, rar: 1, from: 'start' },
  { name: 'Headhunter', top: 0x5a4030, pants: 0x3a3a2a, skin: 0xf0c090, hair: 0xd0a040, helmet: null, accent: 0xe08040, rar: 1, from: 'shop', price: 100 },
  { name: 'Spitfire', top: 0x2a2a30, pants: 0x50463a, skin: 0x9a6a4a, hair: 0x101010, helmet: 0x303034, accent: 0xff5040, rar: 1, from: 'shop', price: 100 },
  { name: 'Wildcat', top: 0x7a2a2a, pants: 0x2a3a5a, skin: 0xe8b890, hair: 0x6a3a1a, helmet: null, accent: 0xffd040, rar: 2, from: 'shop', price: 150 },
  { name: 'Renegade', top: 0x8a1a2a, pants: 0x1a1a2a, skin: 0xf2c8a0, hair: 0x2a1a10, helmet: null, accent: 0xff3050, rar: 2, from: 'shop', price: 150 },
  { name: 'Raven', top: 0x1a1a24, pants: 0x14141c, skin: 0x3a3a50, hair: 0x101018, helmet: 0x20202a, accent: 0x9050ff, rar: 3, from: 'shop', price: 200 },
  { name: 'Skull', top: 0x101014, pants: 0x101014, skin: 0xeeeeee, hair: 0x101010, helmet: null, accent: 0xffffff, rar: 3, from: 'shop', price: 250 },
  { name: 'Hopefull', top: 0x174b91, pants: 0x171a20, skin: 0xe8b99c, hair: 0x087fc9, helmet: 0x242832, accent: 0x20bde8, rar: 2, from: 'shop', price: 200 },
  { name: 'Nyra', top: 0x3f5590, pants: 0x1c1c22, skin: 0xf2c4a0, hair: 0x4f86e0, helmet: null, accent: 0xd9a63a, rar: 4, from: 'shop', price: 300 },
  // ---- Battle Pass ----
  { name: 'Brix', top: 0x2c4a78, pants: 0x2c4a78, skin: 0xd8a27a, hair: 0x8a4a20, helmet: 0xf2c21a, accent: 0xf07a12, rar: 2, from: 'pass', tag: 'Builds faster than you can shoot.' },
  { name: 'Marlow', top: 0x0f7f86, pants: 0x1d1b26, skin: 0x7a4a34, hair: 0xe0388c, helmet: null, accent: 0xff4fa8, rar: 3, from: 'pass', tag: 'Turn it up. The whole island should hear it.' },
  { name: 'Don Velvet', top: 0x5b2a86, pants: 0x4a226e, skin: 0xd8a882, hair: 0x17120f, helmet: null, accent: 0xe8b84a, rar: 3, from: 'pass', tag: 'An offer the lobby can\'t refuse.' },
  { name: 'Kelda', top: 0x2f6f86, pants: 0x3a3f4a, skin: 0xf0d0bc, hair: 0xe6e2d6, helmet: null, accent: 0x2f8fb4, rar: 3, from: 'pass', tag: 'The cold stopped following her years ago.' },
  { name: 'Volt', top: 0x17181d, pants: 0x121318, skin: 0xe0b090, hair: 0x15120f, helmet: 0x17181d, accent: 0xd8ff1a, rar: 4, from: 'pass', tag: 'Fully charged. No off switch.' },
  { name: 'Magmar', top: 0x2e2623, pants: 0x17110f, skin: 0x8a5a44, hair: 0x1a0d08, helmet: 0x2e2623, accent: 0xff5a10, rar: 4, from: 'pass', tag: 'Forged under the island. Still hot.' },
  { name: 'Brix · Night Shift', base: 10, style: { h: 0.23, s: 1.0, v: 0.9 }, top: 0x4a2c78, pants: 0x4a2c78, accent: 0x5ad812, rar: 2, from: 'pass', tag: 'Same job, different hours.' },
  { name: 'Marlow · Sunset', base: 11, style: { h: 0.52, s: 1.15, v: 1.1 }, top: 0x86300f, pants: 0x1d1b26, accent: 0x4fffa8, rar: 3, from: 'pass', tag: 'Golden hour, all day long.' },
  { name: 'Don Velvet · Ivory', base: 12, style: { h: 0, s: 1, v: 1, t: 0xf0e6d2, m: 0.95 }, top: 0xe8e0d0, pants: 0xd8d0c0, accent: 0xe8b84a, rar: 3, from: 'pass', tag: 'Spotless suit. Spotless record.' },
  { name: 'Kelda · Ember', base: 13, style: { h: 0.47, s: 1.1, v: 1.0 }, top: 0x862f34, pants: 0x3a3f4a, accent: 0xff8a7f, rar: 3, from: 'pass', tag: 'Even ice can burn.' },
  { name: 'Volt · Overload', base: 14, style: { h: 0.62, s: 1, v: 1.1 }, top: 0x17181d, pants: 0x121318, accent: 0xb41aff, rar: 4, from: 'pass', tag: 'Pushed past the red line.' },
];

export const BOT_NAMES = [
    // Normale Gamertags
    'OktopussyHD',
    'justin ay goty',
    'xXKevinXx',
    'MarlonHD',
    'NicoFN',
    'Timo_47',
    'LucaOnTop',
    'KürbisJan19',
    'Maximilian09',
    'Eliasツ',
    'Jonas.exe',
    'FinnPlayz',
    'RedoGIG',
    'TimVollert67',
    'Mailina884',
    'Lennart',
    'MikaFPS',
    'JulianYT',
    'Tommy47',
    'AlexM',

    // Lustige Namen
    'PapaIstAFK',
    'PAPAHATDAS',
    'BinGleichWeg',
    'WerIstDas',
    'DeinNachbar',
    'OmaZockt',
    'KeinPlanBruder',
    'HabKeinAim',
    'EinfachNurTim',
    'DerAndere',
    'WarteKurz',
    'HabeLag',
    'NichtMeinMain',
    'GratisKill',
    'WoIstMeinTeam',
    'KommNichtKlar',
    'BinAufKlo',
    'RentnerMitAim',
    'OnkelDieter',
    'HansPeter69',
    'Marinaistaufgestanden',
    'Toadie1991',

    // Random / realistische Usernames
    'itsmarlon',
    'notyourmate',
    'unknownplayer',
    'xjustin',
    'mrxnico',
    'lennyw',
    'onlymika',
    'maybealex',
    'NurEineRunde',
    'HabKeineMats',

    // Troll-Namen
    'Fipawlow',
    'Powergirl55',
    'Saphirstein',
    'Verborgener'
];
