const AUTO_POTION_VERSION = '2.0.0';
const AUTO_POTION_REQUIRED = '2.0.0-beta.5';
const CONFIG = { scanRadius: 10, brewCheckTicks: 20, clickDelay: { min: 50, max: 150 }, fuelThreshold: 5, maxRetries: 3, debug: false, autoScanInterval: 600, hudX: 10, hudY: 10 };
const State = Object.freeze({ IDLE: 'IDLE', PARSING: 'PARSING', SCANNING: 'SCANNING', LOADING: 'LOADING', BREWING: 'BREWING', EXTRACTING: 'EXTRACTING', ERROR: 'ERROR', COMPLETE: 'COMPLETE', AUTO_SCAN: 'AUTO_SCAN', SIMULATE: 'SIMULATE' });
let currentState = State.IDLE, currentTask = null, taskQueue = [], scannedStands = [], scannedChests = { input: [], fuel: [], output: [], modifier: [] }, lastScanTick = 0;
let hudElements = null, hudVisible = true, autoMode = false, autoTargets = [], autoLastScan = CONFIG.autoScanInterval, debugMode = false;

function dlog(m) { if (CONFIG.debug || debugMode) Chat.log('§b[AutoPotion] §7' + m); }
function elog(m) { Chat.log('§c[AutoPotion] §4ERROR: §c' + m); }
function slog(m) { Chat.log('§a[AutoPotion] §2' + m); }
function levenshtein(a, b) { const m = []; for (let i = 0; i <= b.length; i++) { m[i] = [i]; for (let j = 1; j <= a.length; j++) m[i][j] = i === 0 ? j : Math.min(m[i - 1][j - 1] + (b[i - 1] !== a[j - 1] ? 1 : 0), m[i - 1][j] + 1, m[i][j - 1] + 1); } return m[b.length][a.length]; }

const POTION_IDS = {
  WATER_BOTTLE: 'minecraft:potion{Potion:"minecraft:water"}', AWKWARD: 'minecraft:potion{Potion:"minecraft:awkward"}',
  NIGHT_VISION: 'minecraft:potion{Potion:"minecraft:night_vision"}', INVISIBILITY: 'minecraft:potion{Potion:"minecraft:invisibility"}',
  LEAPING: 'minecraft:potion{Potion:"minecraft:leaping"}', LEAPING_LONG: 'minecraft:potion{Potion:"minecraft:long_leaping"}',
  SWIFTNESS: 'minecraft:potion{Potion:"minecraft:swiftness"}', SWIFTNESS_LONG: 'minecraft:potion{Potion:"minecraft:long_swiftness"}', SWIFTNESS_STRONG: 'minecraft:potion{Potion:"minecraft:strong_swiftness"}',
  HEALING: 'minecraft:potion{Potion:"minecraft:healing"}', HEALING_STRONG: 'minecraft:potion{Potion:"minecraft:strong_healing"}',
  HARMING: 'minecraft:potion{Potion:"minecraft:harming"}', HARMING_STRONG: 'minecraft:potion{Potion:"minecraft:strong_harming"}',
  POISON: 'minecraft:potion{Potion:"minecraft:poison"}', POISON_LONG: 'minecraft:potion{Potion:"minecraft:long_poison"}', POISON_STRONG: 'minecraft:potion{Potion:"minecraft:strong_poison"}',
  REGENERATION: 'minecraft:potion{Potion:"minecraft:regeneration"}', REGENERATION_LONG: 'minecraft:potion{Potion:"minecraft:long_regeneration"}', REGENERATION_STRONG: 'minecraft:potion{Potion:"minecraft:strong_regeneration"}',
  STRENGTH: 'minecraft:potion{Potion:"minecraft:strength"}', STRENGTH_LONG: 'minecraft:potion{Potion:"minecraft:long_strength"}', STRENGTH_STRONG: 'minecraft:potion{Potion:"minecraft:strong_strength"}',
  WEAKNESS: 'minecraft:potion{Potion:"minecraft:weakness"}', WEAKNESS_LONG: 'minecraft:potion{Potion:"minecraft:long_weakness"}',
  SLOWNESS: 'minecraft:potion{Potion:"minecraft:slowness"}', SLOWNESS_LONG: 'minecraft:potion{Potion:"minecraft:long_slowness"}', SLOWNESS_STRONG: 'minecraft:potion{Potion:"minecraft:strong_slowness"}',
  TURTLE_MASTER: 'minecraft:potion{Potion:"minecraft:turtle_master"}', TURTLE_MASTER_LONG: 'minecraft:potion{Potion:"minecraft:long_turtle_master"}', TURTLE_MASTER_STRONG: 'minecraft:potion{Potion:"minecraft:strong_turtle_master"}',
  WATER_BREATHING: 'minecraft:potion{Potion:"minecraft:water_breathing"}', WATER_BREATHING_LONG: 'minecraft:potion{Potion:"minecraft:long_water_breathing"}',
  FIRE_RESISTANCE: 'minecraft:potion{Potion:"minecraft:fire_resistance"}', FIRE_RESISTANCE_LONG: 'minecraft:potion{Potion:"minecraft:long_fire_resistance"}',
  SLOW_FALLING: 'minecraft:potion{Potion:"minecraft:slow_falling"}', SLOW_FALLING_LONG: 'minecraft:potion{Potion:"minecraft:long_slow_falling"}',
  NIGHT_VISION_LONG: 'minecraft:potion{Potion:"minecraft:long_night_vision"}', INVISIBILITY_LONG: 'minecraft:potion{Potion:"minecraft:long_invisibility"}',
  WATER_BOTTLE_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:water"}', AWKWARD_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:awkward"}', AWKWARD_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:awkward"}',
  NIGHT_VISION_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:night_vision"}', NIGHT_VISION_SPLASH_LONG: 'minecraft:splash_potion{Potion:"minecraft:long_night_vision"}', NIGHT_VISION_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:night_vision"}', NIGHT_VISION_LINGER_LONG: 'minecraft:lingering_potion{Potion:"minecraft:long_night_vision"}',
  INVISIBILITY_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:invisibility"}', INVISIBILITY_SPLASH_LONG: 'minecraft:splash_potion{Potion:"minecraft:long_invisibility"}', INVISIBILITY_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:invisibility"}', INVISIBILITY_LINGER_LONG: 'minecraft:lingering_potion{Potion:"minecraft:long_invisibility"}',
  LEAPING_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:leaping"}', LEAPING_SPLASH_LONG: 'minecraft:splash_potion{Potion:"minecraft:long_leaping"}', LEAPING_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:leaping"}', LEAPING_LINGER_LONG: 'minecraft:lingering_potion{Potion:"minecraft:long_leaping"}',
  SWIFTNESS_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:swiftness"}', SWIFTNESS_SPLASH_LONG: 'minecraft:splash_potion{Potion:"minecraft:long_swiftness"}', SWIFTNESS_SPLASH_STRONG: 'minecraft:splash_potion{Potion:"minecraft:strong_swiftness"}', SWIFTNESS_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:swiftness"}', SWIFTNESS_LINGER_LONG: 'minecraft:lingering_potion{Potion:"minecraft:long_swiftness"}', SWIFTNESS_LINGER_STRONG: 'minecraft:lingering_potion{Potion:"minecraft:strong_swiftness"}',
  HEALING_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:healing"}', HEALING_SPLASH_STRONG: 'minecraft:splash_potion{Potion:"minecraft:strong_healing"}', HEALING_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:healing"}', HEALING_LINGER_STRONG: 'minecraft:lingering_potion{Potion:"minecraft:strong_healing"}',
  HARMING_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:harming"}', HARMING_SPLASH_STRONG: 'minecraft:splash_potion{Potion:"minecraft:strong_harming"}', HARMING_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:harming"}', HARMING_LINGER_STRONG: 'minecraft:lingering_potion{Potion:"minecraft:strong_harming"}',
  POISON_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:poison"}', POISON_SPLASH_LONG: 'minecraft:splash_potion{Potion:"minecraft:long_poison"}', POISON_SPLASH_STRONG: 'minecraft:splash_potion{Potion:"minecraft:strong_poison"}', POISON_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:poison"}', POISON_LINGER_LONG: 'minecraft:lingering_potion{Potion:"minecraft:long_poison"}', POISON_LINGER_STRONG: 'minecraft:lingering_potion{Potion:"minecraft:strong_poison"}',
  REGENERATION_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:regeneration"}', REGENERATION_SPLASH_LONG: 'minecraft:splash_potion{Potion:"minecraft:long_regeneration"}', REGENERATION_SPLASH_STRONG: 'minecraft:splash_potion{Potion:"minecraft:strong_regeneration"}', REGENERATION_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:regeneration"}', REGENERATION_LINGER_LONG: 'minecraft:lingering_potion{Potion:"minecraft:long_regeneration"}', REGENERATION_LINGER_STRONG: 'minecraft:lingering_potion{Potion:"minecraft:strong_regeneration"}',
  STRENGTH_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:strength"}', STRENGTH_SPLASH_LONG: 'minecraft:splash_potion{Potion:"minecraft:long_strength"}', STRENGTH_SPLASH_STRONG: 'minecraft:splash_potion{Potion:"minecraft:strong_strength"}', STRENGTH_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:strength"}', STRENGTH_LINGER_LONG: 'minecraft:lingering_potion{Potion:"minecraft:long_strength"}', STRENGTH_LINGER_STRONG: 'minecraft:lingering_potion{Potion:"minecraft:strong_strength"}',
  WEAKNESS_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:weakness"}', WEAKNESS_SPLASH_LONG: 'minecraft:splash_potion{Potion:"minecraft:long_weakness"}', WEAKNESS_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:weakness"}', WEAKNESS_LINGER_LONG: 'minecraft:lingering_potion{Potion:"minecraft:long_weakness"}',
  SLOWNESS_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:slowness"}', SLOWNESS_SPLASH_LONG: 'minecraft:splash_potion{Potion:"minecraft:long_slowness"}', SLOWNESS_SPLASH_STRONG: 'minecraft:splash_potion{Potion:"minecraft:strong_slowness"}', SLOWNESS_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:slowness"}', SLOWNESS_LINGER_LONG: 'minecraft:lingering_potion{Potion:"minecraft:long_slowness"}', SLOWNESS_LINGER_STRONG: 'minecraft:lingering_potion{Potion:"minecraft:strong_slowness"}',
  TURTLE_MASTER_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:turtle_master"}', TURTLE_MASTER_SPLASH_LONG: 'minecraft:splash_potion{Potion:"minecraft:long_turtle_master"}', TURTLE_MASTER_SPLASH_STRONG: 'minecraft:splash_potion{Potion:"minecraft:strong_turtle_master"}', TURTLE_MASTER_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:turtle_master"}', TURTLE_MASTER_LINGER_LONG: 'minecraft:lingering_potion{Potion:"minecraft:long_turtle_master"}', TURTLE_MASTER_LINGER_STRONG: 'minecraft:lingering_potion{Potion:"minecraft:strong_turtle_master"}',
  WATER_BREATHING_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:water_breathing"}', WATER_BREATHING_SPLASH_LONG: 'minecraft:splash_potion{Potion:"minecraft:long_water_breathing"}', WATER_BREATHING_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:water_breathing"}', WATER_BREATHING_LINGER_LONG: 'minecraft:lingering_potion{Potion:"minecraft:long_water_breathing"}',
  FIRE_RESISTANCE_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:fire_resistance"}', FIRE_RESISTANCE_SPLASH_LONG: 'minecraft:splash_potion{Potion:"minecraft:long_fire_resistance"}', FIRE_RESISTANCE_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:fire_resistance"}', FIRE_RESISTANCE_LINGER_LONG: 'minecraft:lingering_potion{Potion:"minecraft:long_fire_resistance"}',
  SLOW_FALLING_SPLASH: 'minecraft:splash_potion{Potion:"minecraft:slow_falling"}', SLOW_FALLING_SPLASH_LONG: 'minecraft:splash_potion{Potion:"minecraft:long_slow_falling"}', SLOW_FALLING_LINGER: 'minecraft:lingering_potion{Potion:"minecraft:slow_falling"}', SLOW_FALLING_LINGER_LONG: 'minecraft:lingering_potion{Potion:"minecraft:long_slow_falling"}',
};

const INGREDIENTS = {
  NETHER_WART: 'minecraft:nether_wart', REDSTONE: 'minecraft:redstone', GLOWSTONE: 'minecraft:glowstone_dust',
  FERMENTED_SPIDER_EYE: 'minecraft:fermented_spider_eye', GUNPOWDER: 'minecraft:gunpowder', DRAGONS_BREATH: 'minecraft:dragon_breath',
  BLAZE_POWDER: 'minecraft:blaze_powder', GHAST_TEAR: 'minecraft:ghast_tear', GLISTERING_MELON: 'minecraft:glistering_melon_slice',
  SPIDER_EYE: 'minecraft:spider_eye', SUGAR: 'minecraft:sugar', RABBITS_FOOT: 'minecraft:rabbit_foot',
  GOLDEN_CARROT: 'minecraft:golden_carrot', PUFFERFISH: 'minecraft:pufferfish', MAGMA_CREAM: 'minecraft:magma_cream',
  TURTLE_HELMET: 'minecraft:turtle_helmet', PHANTOM_MEMBRANE: 'minecraft:phantom_membrane',
};

const STEPS = {
  W2A: { ing: INGREDIENTS.NETHER_WART, from: POTION_IDS.WATER_BOTTLE, to: POTION_IDS.AWKWARD, lbl: 'Wart → Awkward' },
  A2NV: { ing: INGREDIENTS.GOLDEN_CARROT, from: POTION_IDS.AWKWARD, to: POTION_IDS.NIGHT_VISION, lbl: 'Carrot → Night Vision' },
  A2SW: { ing: INGREDIENTS.SUGAR, from: POTION_IDS.AWKWARD, to: POTION_IDS.SWIFTNESS, lbl: 'Sugar → Swiftness' },
  A2HE: { ing: INGREDIENTS.GLISTERING_MELON, from: POTION_IDS.AWKWARD, to: POTION_IDS.HEALING, lbl: 'Melon → Healing' },
  A2PO: { ing: INGREDIENTS.SPIDER_EYE, from: POTION_IDS.AWKWARD, to: POTION_IDS.POISON, lbl: 'Eye → Poison' },
  A2ST: { ing: INGREDIENTS.BLAZE_POWDER, from: POTION_IDS.AWKWARD, to: POTION_IDS.STRENGTH, lbl: 'Blaze → Strength' },
  A2RE: { ing: INGREDIENTS.GHAST_TEAR, from: POTION_IDS.AWKWARD, to: POTION_IDS.REGENERATION, lbl: 'Tear → Regen' },
  A2LE: { ing: INGREDIENTS.RABBITS_FOOT, from: POTION_IDS.AWKWARD, to: POTION_IDS.LEAPING, lbl: 'Foot → Leaping' },
  A2WB: { ing: INGREDIENTS.PUFFERFISH, from: POTION_IDS.AWKWARD, to: POTION_IDS.WATER_BREATHING, lbl: 'Fish → Water Breath' },
  A2FR: { ing: INGREDIENTS.MAGMA_CREAM, from: POTION_IDS.AWKWARD, to: POTION_IDS.FIRE_RESISTANCE, lbl: 'Cream → Fire Res' },
  A2SF: { ing: INGREDIENTS.PHANTOM_MEMBRANE, from: POTION_IDS.AWKWARD, to: POTION_IDS.SLOW_FALLING, lbl: 'Membrane → Slow Fall' },
  A2TM: { ing: INGREDIENTS.TURTLE_HELMET, from: POTION_IDS.AWKWARD, to: POTION_IDS.TURTLE_MASTER, lbl: 'Helmet → Turtle' },
  NV2IN: { ing: INGREDIENTS.FERMENTED_SPIDER_EYE, from: POTION_IDS.NIGHT_VISION, to: POTION_IDS.INVISIBILITY, lbl: 'FSE → Invis' },
  SW2SL: { ing: INGREDIENTS.FERMENTED_SPIDER_EYE, from: POTION_IDS.SWIFTNESS, to: POTION_IDS.SLOWNESS, lbl: 'FSE → Slow' },
  LE2SL: { ing: INGREDIENTS.FERMENTED_SPIDER_EYE, from: POTION_IDS.LEAPING, to: POTION_IDS.SLOWNESS, lbl: 'FSE → Slow' },
  HE2HA: { ing: INGREDIENTS.FERMENTED_SPIDER_EYE, from: POTION_IDS.HEALING, to: POTION_IDS.HARMING, lbl: 'FSE → Harm' },
  PO2HA: { ing: INGREDIENTS.FERMENTED_SPIDER_EYE, from: POTION_IDS.POISON, to: POTION_IDS.HARMING, lbl: 'FSE → Harm' },
  W2WE: { ing: INGREDIENTS.FERMENTED_SPIDER_EYE, from: POTION_IDS.WATER_BOTTLE, to: POTION_IDS.WEAKNESS, lbl: 'FSE → Weakness' },
  MOD_REDSTONE: { ing: INGREDIENTS.REDSTONE, lbl: 'Redstone', isMod: true },
  MOD_GLOWSTONE: { ing: INGREDIENTS.GLOWSTONE, lbl: 'Glowstone Dust', isMod: true },
  MOD_GUNPOWDER: { ing: INGREDIENTS.GUNPOWDER, lbl: 'Gunpowder', isMod: true },
  MOD_DRAGON_BREATH: { ing: INGREDIENTS.DRAGONS_BREATH, lbl: 'Dragon Breath', isMod: true },
};

const EXT = { ing: INGREDIENTS.REDSTONE, lbl: 'Redstone Extend', isMod: true };
const AMP = { ing: INGREDIENTS.GLOWSTONE, lbl: 'Glowstone Amp', isMod: true };
const SPLASH = { ing: INGREDIENTS.GUNPOWDER, lbl: 'Gunpowder Splash', isMod: true };
const LINGER = { ing: INGREDIENTS.DRAGONS_BREATH, lbl: 'Breath Lingering', isMod: true };

const TREES = {};
function addPath(id, steps) { TREES[id] = steps.map(s => ({ ...s })); }

addPath(POTION_IDS.AWKWARD, [STEPS.W2A]);
addPath(POTION_IDS.NIGHT_VISION, [STEPS.W2A, STEPS.A2NV]);
addPath(POTION_IDS.INVISIBILITY, [STEPS.W2A, STEPS.A2NV, STEPS.NV2IN]);
addPath(POTION_IDS.SWIFTNESS, [STEPS.W2A, STEPS.A2SW]);
addPath(POTION_IDS.HEALING, [STEPS.W2A, STEPS.A2HE]);
addPath(POTION_IDS.POISON, [STEPS.W2A, STEPS.A2PO]);
addPath(POTION_IDS.STRENGTH, [STEPS.W2A, STEPS.A2ST]);
addPath(POTION_IDS.REGENERATION, [STEPS.W2A, STEPS.A2RE]);
addPath(POTION_IDS.LEAPING, [STEPS.W2A, STEPS.A2LE]);
addPath(POTION_IDS.WATER_BREATHING, [STEPS.W2A, STEPS.A2WB]);
addPath(POTION_IDS.FIRE_RESISTANCE, [STEPS.W2A, STEPS.A2FR]);
addPath(POTION_IDS.SLOW_FALLING, [STEPS.W2A, STEPS.A2SF]);
addPath(POTION_IDS.TURTLE_MASTER, [STEPS.W2A, STEPS.A2TM]);
addPath(POTION_IDS.HARMING, [STEPS.W2A, STEPS.A2PO, STEPS.PO2HA]);
addPath(POTION_IDS.WEAKNESS, [STEPS.W2WE]);
addPath(POTION_IDS.SLOWNESS, [STEPS.W2A, STEPS.A2LE, STEPS.LE2SL]);

// Long (extended) variants
addPath(POTION_IDS.NIGHT_VISION_LONG, [STEPS.W2A, STEPS.A2NV, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.INVISIBILITY_LONG, [STEPS.W2A, STEPS.A2NV, STEPS.NV2IN, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.LEAPING_LONG, [STEPS.W2A, STEPS.A2LE, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.SWIFTNESS_LONG, [STEPS.W2A, STEPS.A2SW, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.POISON_LONG, [STEPS.W2A, STEPS.A2PO, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.REGENERATION_LONG, [STEPS.W2A, STEPS.A2RE, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.STRENGTH_LONG, [STEPS.W2A, STEPS.A2ST, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.WEAKNESS_LONG, [STEPS.W2WE, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.SLOWNESS_LONG, [STEPS.W2A, STEPS.A2LE, STEPS.LE2SL, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.TURTLE_MASTER_LONG, [STEPS.W2A, STEPS.A2TM, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.WATER_BREATHING_LONG, [STEPS.W2A, STEPS.A2WB, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.FIRE_RESISTANCE_LONG, [STEPS.W2A, STEPS.A2FR, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.SLOW_FALLING_LONG, [STEPS.W2A, STEPS.A2SF, STEPS.MOD_REDSTONE]);

// Strong (II) variants
addPath(POTION_IDS.SWIFTNESS_STRONG, [STEPS.W2A, STEPS.A2SW, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.HEALING_STRONG, [STEPS.W2A, STEPS.A2HE, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.HARMING_STRONG, [STEPS.W2A, STEPS.A2PO, STEPS.PO2HA, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.POISON_STRONG, [STEPS.W2A, STEPS.A2PO, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.REGENERATION_STRONG, [STEPS.W2A, STEPS.A2RE, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.STRENGTH_STRONG, [STEPS.W2A, STEPS.A2ST, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.SLOWNESS_STRONG, [STEPS.W2A, STEPS.A2LE, STEPS.LE2SL, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.TURTLE_MASTER_STRONG, [STEPS.W2A, STEPS.A2TM, STEPS.MOD_GLOWSTONE]);

// Splash variants
addPath(POTION_IDS.WATER_BOTTLE_SPLASH, [STEPS.W2A, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.AWKWARD_SPLASH, [STEPS.W2A, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.NIGHT_VISION_SPLASH, [STEPS.W2A, STEPS.A2NV, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.INVISIBILITY_SPLASH, [STEPS.W2A, STEPS.A2NV, STEPS.NV2IN, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.LEAPING_SPLASH, [STEPS.W2A, STEPS.A2LE, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.SWIFTNESS_SPLASH, [STEPS.W2A, STEPS.A2SW, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.HEALING_SPLASH, [STEPS.W2A, STEPS.A2HE, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.HARMING_SPLASH, [STEPS.W2A, STEPS.A2PO, STEPS.PO2HA, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.POISON_SPLASH, [STEPS.W2A, STEPS.A2PO, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.REGENERATION_SPLASH, [STEPS.W2A, STEPS.A2RE, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.STRENGTH_SPLASH, [STEPS.W2A, STEPS.A2ST, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.WEAKNESS_SPLASH, [STEPS.W2WE, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.SLOWNESS_SPLASH, [STEPS.W2A, STEPS.A2LE, STEPS.LE2SL, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.TURTLE_MASTER_SPLASH, [STEPS.W2A, STEPS.A2TM, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.WATER_BREATHING_SPLASH, [STEPS.W2A, STEPS.A2WB, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.FIRE_RESISTANCE_SPLASH, [STEPS.W2A, STEPS.A2FR, STEPS.MOD_GUNPOWDER]);
addPath(POTION_IDS.SLOW_FALLING_SPLASH, [STEPS.W2A, STEPS.A2SF, STEPS.MOD_GUNPOWDER]);

// Lingering variants
addPath(POTION_IDS.WATER_BOTTLE_LINGER, [STEPS.W2A, STEPS.MOD_DRAGON_BREATH]);
addPath(POTION_IDS.NIGHT_VISION_LINGER, [STEPS.W2A, STEPS.A2NV, STEPS.MOD_DRAGON_BREATH]);
addPath(POTION_IDS.INVISIBILITY_LINGER, [STEPS.W2A, STEPS.A2NV, STEPS.NV2IN, STEPS.MOD_DRAGON_BREATH]);
addPath(POTION_IDS.LEAPING_LINGER, [STEPS.W2A, STEPS.A2LE, STEPS.MOD_DRAGON_BREATH]);
addPath(POTION_IDS.SWIFTNESS_LINGER, [STEPS.W2A, STEPS.A2SW, STEPS.MOD_DRAGON_BREATH]);
addPath(POTION_IDS.HEALING_LINGER, [STEPS.W2A, STEPS.A2HE, STEPS.MOD_DRAGON_BREATH]);
addPath(POTION_IDS.HARMING_LINGER, [STEPS.W2A, STEPS.A2PO, STEPS.PO2HA, STEPS.MOD_DRAGON_BREATH]);
addPath(POTION_IDS.POISON_LINGER, [STEPS.W2A, STEPS.A2PO, STEPS.MOD_DRAGON_BREATH]);
addPath(POTION_IDS.REGENERATION_LINGER, [STEPS.W2A, STEPS.A2RE, STEPS.MOD_DRAGON_BREATH]);
addPath(POTION_IDS.STRENGTH_LINGER, [STEPS.W2A, STEPS.A2ST, STEPS.MOD_DRAGON_BREATH]);
addPath(POTION_IDS.WEAKNESS_LINGER, [STEPS.W2WE, STEPS.MOD_DRAGON_BREATH]);
addPath(POTION_IDS.SLOWNESS_LINGER, [STEPS.W2A, STEPS.A2LE, STEPS.LE2SL, STEPS.MOD_DRAGON_BREATH]);
addPath(POTION_IDS.TURTLE_MASTER_LINGER, [STEPS.W2A, STEPS.A2TM, STEPS.MOD_DRAGON_BREATH]);
addPath(POTION_IDS.WATER_BREATHING_LINGER, [STEPS.W2A, STEPS.A2WB, STEPS.MOD_DRAGON_BREATH]);
addPath(POTION_IDS.FIRE_RESISTANCE_LINGER, [STEPS.W2A, STEPS.A2FR, STEPS.MOD_DRAGON_BREATH]);
addPath(POTION_IDS.SLOW_FALLING_LINGER, [STEPS.W2A, STEPS.A2SF, STEPS.MOD_DRAGON_BREATH]);

// Splash + Long variants (redstone-extendable potions)
addPath(POTION_IDS.NIGHT_VISION_SPLASH_LONG, [STEPS.W2A, STEPS.A2NV, STEPS.MOD_GUNPOWDER, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.INVISIBILITY_SPLASH_LONG, [STEPS.W2A, STEPS.A2NV, STEPS.NV2IN, STEPS.MOD_GUNPOWDER, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.LEAPING_SPLASH_LONG, [STEPS.W2A, STEPS.A2LE, STEPS.MOD_GUNPOWDER, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.SWIFTNESS_SPLASH_LONG, [STEPS.W2A, STEPS.A2SW, STEPS.MOD_GUNPOWDER, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.POISON_SPLASH_LONG, [STEPS.W2A, STEPS.A2PO, STEPS.MOD_GUNPOWDER, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.REGENERATION_SPLASH_LONG, [STEPS.W2A, STEPS.A2RE, STEPS.MOD_GUNPOWDER, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.STRENGTH_SPLASH_LONG, [STEPS.W2A, STEPS.A2ST, STEPS.MOD_GUNPOWDER, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.WEAKNESS_SPLASH_LONG, [STEPS.W2WE, STEPS.MOD_GUNPOWDER, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.SLOWNESS_SPLASH_LONG, [STEPS.W2A, STEPS.A2LE, STEPS.LE2SL, STEPS.MOD_GUNPOWDER, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.TURTLE_MASTER_SPLASH_LONG, [STEPS.W2A, STEPS.A2TM, STEPS.MOD_GUNPOWDER, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.WATER_BREATHING_SPLASH_LONG, [STEPS.W2A, STEPS.A2WB, STEPS.MOD_GUNPOWDER, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.FIRE_RESISTANCE_SPLASH_LONG, [STEPS.W2A, STEPS.A2FR, STEPS.MOD_GUNPOWDER, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.SLOW_FALLING_SPLASH_LONG, [STEPS.W2A, STEPS.A2SF, STEPS.MOD_GUNPOWDER, STEPS.MOD_REDSTONE]);

// Splash + Strong variants (glowstone-amplifiable potions)
addPath(POTION_IDS.SWIFTNESS_SPLASH_STRONG, [STEPS.W2A, STEPS.A2SW, STEPS.MOD_GUNPOWDER, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.HEALING_SPLASH_STRONG, [STEPS.W2A, STEPS.A2HE, STEPS.MOD_GUNPOWDER, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.HARMING_SPLASH_STRONG, [STEPS.W2A, STEPS.A2PO, STEPS.PO2HA, STEPS.MOD_GUNPOWDER, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.POISON_SPLASH_STRONG, [STEPS.W2A, STEPS.A2PO, STEPS.MOD_GUNPOWDER, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.REGENERATION_SPLASH_STRONG, [STEPS.W2A, STEPS.A2RE, STEPS.MOD_GUNPOWDER, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.STRENGTH_SPLASH_STRONG, [STEPS.W2A, STEPS.A2ST, STEPS.MOD_GUNPOWDER, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.SLOWNESS_SPLASH_STRONG, [STEPS.W2A, STEPS.A2LE, STEPS.LE2SL, STEPS.MOD_GUNPOWDER, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.TURTLE_MASTER_SPLASH_STRONG, [STEPS.W2A, STEPS.A2TM, STEPS.MOD_GUNPOWDER, STEPS.MOD_GLOWSTONE]);

// Lingering + Long variants
addPath(POTION_IDS.NIGHT_VISION_LINGER_LONG, [STEPS.W2A, STEPS.A2NV, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.INVISIBILITY_LINGER_LONG, [STEPS.W2A, STEPS.A2NV, STEPS.NV2IN, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.LEAPING_LINGER_LONG, [STEPS.W2A, STEPS.A2LE, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.SWIFTNESS_LINGER_LONG, [STEPS.W2A, STEPS.A2SW, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.POISON_LINGER_LONG, [STEPS.W2A, STEPS.A2PO, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.REGENERATION_LINGER_LONG, [STEPS.W2A, STEPS.A2RE, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.STRENGTH_LINGER_LONG, [STEPS.W2A, STEPS.A2ST, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.WEAKNESS_LINGER_LONG, [STEPS.W2WE, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.SLOWNESS_LINGER_LONG, [STEPS.W2A, STEPS.A2LE, STEPS.LE2SL, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.TURTLE_MASTER_LINGER_LONG, [STEPS.W2A, STEPS.A2TM, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.WATER_BREATHING_LINGER_LONG, [STEPS.W2A, STEPS.A2WB, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.FIRE_RESISTANCE_LINGER_LONG, [STEPS.W2A, STEPS.A2FR, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_REDSTONE]);
addPath(POTION_IDS.SLOW_FALLING_LINGER_LONG, [STEPS.W2A, STEPS.A2SF, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_REDSTONE]);

// Lingering + Strong variants
addPath(POTION_IDS.SWIFTNESS_LINGER_STRONG, [STEPS.W2A, STEPS.A2SW, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.HEALING_LINGER_STRONG, [STEPS.W2A, STEPS.A2HE, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.HARMING_LINGER_STRONG, [STEPS.W2A, STEPS.A2PO, STEPS.PO2HA, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.POISON_LINGER_STRONG, [STEPS.W2A, STEPS.A2PO, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.REGENERATION_LINGER_STRONG, [STEPS.W2A, STEPS.A2RE, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.STRENGTH_LINGER_STRONG, [STEPS.W2A, STEPS.A2ST, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.SLOWNESS_LINGER_STRONG, [STEPS.W2A, STEPS.A2LE, STEPS.LE2SL, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_GLOWSTONE]);
addPath(POTION_IDS.TURTLE_MASTER_LINGER_STRONG, [STEPS.W2A, STEPS.A2TM, STEPS.MOD_DRAGON_BREATH, STEPS.MOD_GLOWSTONE]);

const ALIASES = {
  strength: POTION_IDS.STRENGTH, 'strength extended': POTION_IDS.STRENGTH,
  'strength ii': POTION_IDS.STRENGTH, 'strength 2': POTION_IDS.STRENGTH,
  swiftness: POTION_IDS.SWIFTNESS, 'swiftness extended': POTION_IDS.SWIFTNESS,
  'swiftness ii': POTION_IDS.SWIFTNESS, 'swiftness 2': POTION_IDS.SWIFTNESS,
  healing: POTION_IDS.HEALING, 'healing ii': POTION_IDS.HEALING, 'healing 2': POTION_IDS.HEALING,
  harming: POTION_IDS.HARMING, 'harming ii': POTION_IDS.HARMING, 'harming 2': POTION_IDS.HARMING,
  poison: POTION_IDS.POISON, 'poison extended': POTION_IDS.POISON, 'poison ii': POTION_IDS.POISON, 'poison 2': POTION_IDS.POISON,
  regeneration: POTION_IDS.REGENERATION, 'regeneration extended': POTION_IDS.REGENERATION,
  'regeneration ii': POTION_IDS.REGENERATION, 'regeneration 2': POTION_IDS.REGENERATION,
  'night vision': POTION_IDS.NIGHT_VISION, invisibility: POTION_IDS.INVISIBILITY,
  'fire resistance': POTION_IDS.FIRE_RESISTANCE, 'water breathing': POTION_IDS.WATER_BREATHING,
  leaping: POTION_IDS.LEAPING, 'leaping extended': POTION_IDS.LEAPING,
  'leaping ii': POTION_IDS.LEAPING, 'leaping 2': POTION_IDS.LEAPING,
  'slow falling': POTION_IDS.SLOW_FALLING, 'turtle master': POTION_IDS.TURTLE_MASTER,
  weakness: POTION_IDS.WEAKNESS, 'weakness extended': POTION_IDS.WEAKNESS,
  slowness: POTION_IDS.SLOWNESS, 'slowness extended': POTION_IDS.SLOWNESS,
  'slowness iv': POTION_IDS.SLOWNESS, 'slowness 4': POTION_IDS.SLOWNESS,
  awkward: POTION_IDS.AWKWARD, water: POTION_IDS.WATER_BOTTLE,
  'awkward splash': POTION_IDS.AWKWARD_SPLASH, 'awkward lingering': POTION_IDS.AWKWARD_LINGER,
  'night vision extended': POTION_IDS.NIGHT_VISION_LONG, 'night vision splash': POTION_IDS.NIGHT_VISION_SPLASH, 'night vision lingering': POTION_IDS.NIGHT_VISION_LINGER,
  'night vision splash extended': POTION_IDS.NIGHT_VISION_SPLASH_LONG, 'night vision lingering extended': POTION_IDS.NIGHT_VISION_LINGER_LONG,
  'invisibility extended': POTION_IDS.INVISIBILITY_LONG, 'invisibility splash': POTION_IDS.INVISIBILITY_SPLASH, 'invisibility lingering': POTION_IDS.INVISIBILITY_LINGER,
  'invisibility splash extended': POTION_IDS.INVISIBILITY_SPLASH_LONG, 'invisibility lingering extended': POTION_IDS.INVISIBILITY_LINGER_LONG,
  'leaping extended': POTION_IDS.LEAPING_LONG, 'leaping splash': POTION_IDS.LEAPING_SPLASH, 'leaping lingering': POTION_IDS.LEAPING_LINGER,
  'leaping splash extended': POTION_IDS.LEAPING_SPLASH_LONG, 'leaping lingering extended': POTION_IDS.LEAPING_LINGER_LONG,
  'swiftness splash': POTION_IDS.SWIFTNESS_SPLASH, 'swiftness lingering': POTION_IDS.SWIFTNESS_LINGER,
  'swiftness splash extended': POTION_IDS.SWIFTNESS_SPLASH_LONG, 'swiftness splash ii': POTION_IDS.SWIFTNESS_SPLASH_STRONG, 'swiftness splash 2': POTION_IDS.SWIFTNESS_SPLASH_STRONG,
  'swiftness lingering extended': POTION_IDS.SWIFTNESS_LINGER_LONG, 'swiftness lingering ii': POTION_IDS.SWIFTNESS_LINGER_STRONG, 'swiftness lingering 2': POTION_IDS.SWIFTNESS_LINGER_STRONG,
  'healing splash': POTION_IDS.HEALING_SPLASH, 'healing lingering': POTION_IDS.HEALING_LINGER,
  'healing splash ii': POTION_IDS.HEALING_SPLASH_STRONG, 'healing splash 2': POTION_IDS.HEALING_SPLASH_STRONG,
  'healing lingering ii': POTION_IDS.HEALING_LINGER_STRONG, 'healing lingering 2': POTION_IDS.HEALING_LINGER_STRONG,
  'harming splash': POTION_IDS.HARMING_SPLASH, 'harming lingering': POTION_IDS.HARMING_LINGER,
  'harming splash ii': POTION_IDS.HARMING_SPLASH_STRONG, 'harming splash 2': POTION_IDS.HARMING_SPLASH_STRONG,
  'harming lingering ii': POTION_IDS.HARMING_LINGER_STRONG, 'harming lingering 2': POTION_IDS.HARMING_LINGER_STRONG,
  'poison splash': POTION_IDS.POISON_SPLASH, 'poison lingering': POTION_IDS.POISON_LINGER,
  'poison splash extended': POTION_IDS.POISON_SPLASH_LONG, 'poison splash ii': POTION_IDS.POISON_SPLASH_STRONG, 'poison splash 2': POTION_IDS.POISON_SPLASH_STRONG,
  'poison lingering extended': POTION_IDS.POISON_LINGER_LONG, 'poison lingering ii': POTION_IDS.POISON_LINGER_STRONG, 'poison lingering 2': POTION_IDS.POISON_LINGER_STRONG,
  'regen splash': POTION_IDS.REGENERATION_SPLASH, 'regen lingering': POTION_IDS.REGENERATION_LINGER,
  'regen splash extended': POTION_IDS.REGENERATION_SPLASH_LONG, 'regen splash ii': POTION_IDS.REGENERATION_SPLASH_STRONG, 'regen splash 2': POTION_IDS.REGENERATION_SPLASH_STRONG,
  'regen lingering extended': POTION_IDS.REGENERATION_LINGER_LONG, 'regen lingering ii': POTION_IDS.REGENERATION_LINGER_STRONG, 'regen lingering 2': POTION_IDS.REGENERATION_LINGER_STRONG,
  'strength splash': POTION_IDS.STRENGTH_SPLASH, 'strength lingering': POTION_IDS.STRENGTH_LINGER,
  'strength splash extended': POTION_IDS.STRENGTH_SPLASH_LONG, 'strength splash ii': POTION_IDS.STRENGTH_SPLASH_STRONG, 'strength splash 2': POTION_IDS.STRENGTH_SPLASH_STRONG,
  'strength lingering extended': POTION_IDS.STRENGTH_LINGER_LONG, 'strength lingering ii': POTION_IDS.STRENGTH_LINGER_STRONG, 'strength lingering 2': POTION_IDS.STRENGTH_LINGER_STRONG,
  'weakness splash': POTION_IDS.WEAKNESS_SPLASH, 'weakness lingering': POTION_IDS.WEAKNESS_LINGER,
  'weakness splash extended': POTION_IDS.WEAKNESS_SPLASH_LONG, 'weakness lingering extended': POTION_IDS.WEAKNESS_LINGER_LONG,
  'slowness splash': POTION_IDS.SLOWNESS_SPLASH, 'slowness lingering': POTION_IDS.SLOWNESS_LINGER,
  'slowness splash extended': POTION_IDS.SLOWNESS_SPLASH_LONG, 'slowness splash iv': POTION_IDS.SLOWNESS_SPLASH_STRONG, 'slowness splash 4': POTION_IDS.SLOWNESS_SPLASH_STRONG,
  'slowness lingering extended': POTION_IDS.SLOWNESS_LINGER_LONG, 'slowness lingering iv': POTION_IDS.SLOWNESS_LINGER_STRONG, 'slowness lingering 4': POTION_IDS.SLOWNESS_LINGER_STRONG,
  'turtle master splash': POTION_IDS.TURTLE_MASTER_SPLASH, 'turtle master lingering': POTION_IDS.TURTLE_MASTER_LINGER,
  'turtle master splash extended': POTION_IDS.TURTLE_MASTER_SPLASH_LONG, 'turtle master splash ii': POTION_IDS.TURTLE_MASTER_SPLASH_STRONG, 'turtle master splash 2': POTION_IDS.TURTLE_MASTER_SPLASH_STRONG,
  'turtle master lingering extended': POTION_IDS.TURTLE_MASTER_LINGER_LONG, 'turtle master lingering ii': POTION_IDS.TURTLE_MASTER_LINGER_STRONG, 'turtle master lingering 2': POTION_IDS.TURTLE_MASTER_LINGER_STRONG,
  'water breathing splash': POTION_IDS.WATER_BREATHING_SPLASH, 'water breathing lingering': POTION_IDS.WATER_BREATHING_LINGER,
  'water breathing splash extended': POTION_IDS.WATER_BREATHING_SPLASH_LONG, 'water breathing lingering extended': POTION_IDS.WATER_BREATHING_LINGER_LONG,
  'fire resistance splash': POTION_IDS.FIRE_RESISTANCE_SPLASH, 'fire resistance lingering': POTION_IDS.FIRE_RESISTANCE_LINGER,
  'fire resistance splash extended': POTION_IDS.FIRE_RESISTANCE_SPLASH_LONG, 'fire resistance lingering extended': POTION_IDS.FIRE_RESISTANCE_LINGER_LONG,
  'slow falling splash': POTION_IDS.SLOW_FALLING_SPLASH, 'slow falling lingering': POTION_IDS.SLOW_FALLING_LINGER,
  'slow falling splash extended': POTION_IDS.SLOW_FALLING_SPLASH_LONG, 'slow falling lingering extended': POTION_IDS.SLOW_FALLING_LINGER_LONG,
};

const MOD_EXT = { redstone: true, glowstone: false, gunpowder: true, dragonsBreath: true, modLabel: null };
const COMPAT = {};
[POTION_IDS.WATER_BOTTLE, POTION_IDS.AWKWARD,
 POTION_IDS.HEALING, POTION_IDS.HEALING_STRONG, POTION_IDS.HARMING, POTION_IDS.HARMING_STRONG,
 POTION_IDS.FIRE_RESISTANCE, POTION_IDS.FIRE_RESISTANCE_LONG, POTION_IDS.REGENERATION,
 POTION_IDS.REGENERATION_LONG, POTION_IDS.REGENERATION_STRONG, POTION_IDS.STRENGTH,
 POTION_IDS.STRENGTH_LONG, POTION_IDS.STRENGTH_STRONG, POTION_IDS.SWIFTNESS,
 POTION_IDS.SWIFTNESS_LONG, POTION_IDS.SWIFTNESS_STRONG, POTION_IDS.NIGHT_VISION,
 POTION_IDS.NIGHT_VISION_LONG, POTION_IDS.INVISIBILITY, POTION_IDS.INVISIBILITY_LONG,
 POTION_IDS.WATER_BREATHING, POTION_IDS.WATER_BREATHING_LONG,
 POTION_IDS.LEAPING, POTION_IDS.LEAPING_LONG, POTION_IDS.SLOW_FALLING,
 POTION_IDS.SLOW_FALLING_LONG, POTION_IDS.POISON, POTION_IDS.POISON_LONG,
 POTION_IDS.POISON_STRONG, POTION_IDS.WEAKNESS, POTION_IDS.WEAKNESS_LONG,
 POTION_IDS.SLOWNESS, POTION_IDS.SLOWNESS_LONG, POTION_IDS.SLOWNESS_STRONG,
 POTION_IDS.TURTLE_MASTER, POTION_IDS.TURTLE_MASTER_LONG, POTION_IDS.TURTLE_MASTER_STRONG,
 POTION_IDS.WATER_BOTTLE_SPLASH, POTION_IDS.AWKWARD_SPLASH, POTION_IDS.AWKWARD_LINGER,
 POTION_IDS.NIGHT_VISION_SPLASH, POTION_IDS.NIGHT_VISION_SPLASH_LONG, POTION_IDS.NIGHT_VISION_LINGER, POTION_IDS.NIGHT_VISION_LINGER_LONG,
 POTION_IDS.INVISIBILITY_SPLASH, POTION_IDS.INVISIBILITY_SPLASH_LONG, POTION_IDS.INVISIBILITY_LINGER, POTION_IDS.INVISIBILITY_LINGER_LONG,
 POTION_IDS.LEAPING_SPLASH, POTION_IDS.LEAPING_SPLASH_LONG, POTION_IDS.LEAPING_LINGER, POTION_IDS.LEAPING_LINGER_LONG,
 POTION_IDS.SWIFTNESS_SPLASH, POTION_IDS.SWIFTNESS_SPLASH_LONG, POTION_IDS.SWIFTNESS_SPLASH_STRONG,
 POTION_IDS.SWIFTNESS_LINGER, POTION_IDS.SWIFTNESS_LINGER_LONG, POTION_IDS.SWIFTNESS_LINGER_STRONG,
 POTION_IDS.HEALING_SPLASH, POTION_IDS.HEALING_SPLASH_STRONG, POTION_IDS.HEALING_LINGER, POTION_IDS.HEALING_LINGER_STRONG,
 POTION_IDS.HARMING_SPLASH, POTION_IDS.HARMING_SPLASH_STRONG, POTION_IDS.HARMING_LINGER, POTION_IDS.HARMING_LINGER_STRONG,
 POTION_IDS.POISON_SPLASH, POTION_IDS.POISON_SPLASH_LONG, POTION_IDS.POISON_SPLASH_STRONG,
 POTION_IDS.POISON_LINGER, POTION_IDS.POISON_LINGER_LONG, POTION_IDS.POISON_LINGER_STRONG,
 POTION_IDS.REGENERATION_SPLASH, POTION_IDS.REGENERATION_SPLASH_LONG, POTION_IDS.REGENERATION_SPLASH_STRONG,
 POTION_IDS.REGENERATION_LINGER, POTION_IDS.REGENERATION_LINGER_LONG, POTION_IDS.REGENERATION_LINGER_STRONG,
 POTION_IDS.STRENGTH_SPLASH, POTION_IDS.STRENGTH_SPLASH_LONG, POTION_IDS.STRENGTH_SPLASH_STRONG,
 POTION_IDS.STRENGTH_LINGER, POTION_IDS.STRENGTH_LINGER_LONG, POTION_IDS.STRENGTH_LINGER_STRONG,
 POTION_IDS.WEAKNESS_SPLASH, POTION_IDS.WEAKNESS_SPLASH_LONG, POTION_IDS.WEAKNESS_LINGER, POTION_IDS.WEAKNESS_LINGER_LONG,
 POTION_IDS.SLOWNESS_SPLASH, POTION_IDS.SLOWNESS_SPLASH_LONG, POTION_IDS.SLOWNESS_SPLASH_STRONG,
 POTION_IDS.SLOWNESS_LINGER, POTION_IDS.SLOWNESS_LINGER_LONG, POTION_IDS.SLOWNESS_LINGER_STRONG,
 POTION_IDS.TURTLE_MASTER_SPLASH, POTION_IDS.TURTLE_MASTER_SPLASH_LONG, POTION_IDS.TURTLE_MASTER_SPLASH_STRONG,
 POTION_IDS.TURTLE_MASTER_LINGER, POTION_IDS.TURTLE_MASTER_LINGER_LONG, POTION_IDS.TURTLE_MASTER_LINGER_STRONG,
 POTION_IDS.WATER_BREATHING_SPLASH, POTION_IDS.WATER_BREATHING_SPLASH_LONG,
 POTION_IDS.WATER_BREATHING_LINGER, POTION_IDS.WATER_BREATHING_LINGER_LONG,
 POTION_IDS.FIRE_RESISTANCE_SPLASH, POTION_IDS.FIRE_RESISTANCE_SPLASH_LONG,
 POTION_IDS.FIRE_RESISTANCE_LINGER, POTION_IDS.FIRE_RESISTANCE_LINGER_LONG,
 POTION_IDS.SLOW_FALLING_SPLASH, POTION_IDS.SLOW_FALLING_SPLASH_LONG,
 POTION_IDS.SLOW_FALLING_LINGER, POTION_IDS.SLOW_FALLING_LINGER_LONG,
 POTION_IDS.WATER_BOTTLE_LINGER].forEach(id => {
  COMPAT[id] = { redstone: true, glowstone: true, gunpowder: true, dragonsBreath: true };
});

function findRecipe(name) {
  const key = name.toLowerCase().trim();
  if (ALIASES[key]) return ALIASES[key];
  if (TREES[key]) return key;
  for (const [a, t] of Object.entries(ALIASES)) {
    if (key === a || key.startsWith(a + ' ') || key === t) return t;
  }
  const fuzzy = Object.keys(ALIASES).find(a => a.includes(key) || key.includes(a));
  if (fuzzy) return ALIASES[fuzzy];
  const best = Object.keys(ALIASES).reduce((best, a) => { const d = levenshtein(key, a); return d < best.dist ? { alias: a, dist: d } : best; }, { alias: null, dist: 999 });
  if (best.alias && best.dist <= 3) { slog('Did you mean §e' + best.alias + '§a?'); return ALIASES[best.alias]; }
  return null;
}

function listPotions() {
  slog('Available:');
  const names = Object.keys(ALIASES).sort();
  for (let i = 0; i < names.length; i += 4) {
    let l = '  ';
    for (let j = i; j < Math.min(i + 4, names.length); j++) l += '§e' + names[j].padEnd(24);
    Chat.log(l);
  }
}

function waitTicks(t) { while (t-- > 0) Client.waitTick(1); }
function waitMs(ms) { return waitTicks(Math.max(1, Math.floor(ms / 50))); }
function randomDelay() { return CONFIG.clickDelay.min + Math.random() * (CONFIG.clickDelay.max - CONFIG.clickDelay.min); }

async function scanBlocks() {
  dlog('Scanning stands...');
  scannedStands = [];
  try {
    const stands = World.findBlocksMatching('minecraft:brewing_stand', Math.ceil(CONFIG.scanRadius / 16));
    for (let i = 0; i < stands.length; i++) {
      const b = World.getBlock(stands[i].getX(), stands[i].getY(), stands[i].getZ());
      if (b && b.getId() === 'minecraft:brewing_stand') scannedStands.push(stands[i]);
    }
    dlog('Found ' + scannedStands.length + ' stands');
    return scannedStands.length > 0;
  } catch (e) { elog('Scan: ' + e); return false; }
}

async function openStand(pos) {
  try {
    Player.getPlayer().lookAt(pos.getX() + 0.5, pos.getY() + 0.5, pos.getZ() + 0.5);
    await waitTicks(2);
    KeyBind.key('key.use', true); await waitTicks(1); KeyBind.key('key.use', false); await waitTicks(8);
    const inv = Player.openInventory();
    if (inv && inv.getType && inv.getType() === 'Brewing Stand') { dlog('GUI open'); return inv; }
    if (inv && typeof BrewingStandInventory !== 'undefined' && inv instanceof BrewingStandInventory) { dlog('GUI open (class)'); return inv; }
    elog('Not a stand GUI'); if (inv) inv.close(); return null;
  } catch (e) { elog('openStand: ' + e); return null; }
}

function getInventoryItemId(inv, slot) {
  try {
    const s = inv.getSlot(slot);
    if (s && s.getItemId) return s.getItemId();
    return null;
  } catch (e) { return null; }
}

function getInventoryItemCount(inv, slot) {
  try {
    const s = inv.getSlot(slot);
    if (s && s.getCount) return s.getCount();
    return 0;
  } catch (e) { return 0; }
}

async function scanChestContents(chestPos) {
  const items = {};
  try {
    Player.getPlayer().lookAt(chestPos.getX() + 0.5, chestPos.getY() + 0.5, chestPos.getZ() + 0.5);
    await waitTicks(2);
    KeyBind.key('key.use', true); await waitTicks(1); KeyBind.key('key.use', false); await waitTicks(8);
    const inv = Player.openInventory();
    if (!inv) return items;
    const size = inv.getSize ? inv.getSize() : 54;
    for (let s = 0; s < size; s++) {
      const id = getInventoryItemId(inv, s);
      if (id && id !== 'minecraft:air') {
        const cnt = getInventoryItemCount(inv, s);
        items[id] = (items[id] || 0) + cnt;
        const stack = inv.getSlot(s);
        if (stack && isWaterBottle(stack)) items.waterBottleCount = (items.waterBottleCount || 0) + cnt;
      }
    }
    inv.close();
    await waitTicks(4);
  } catch (e) { dlog('Chest scan err: ' + e); }
  return items;
}

function scanPlayerInventory() {
  const items = {};
  try {
    const playerInv = Player.getPlayer().getInventory();
    if (!playerInv) return items;
    const size = playerInv.getSize ? playerInv.getSize() : 36;
    for (let s = 0; s < size; s++) {
      const id = getInventoryItemId(playerInv, s);
      if (id && id !== 'minecraft:air') {
        const cnt = getInventoryItemCount(playerInv, s);
        items[id] = (items[id] || 0) + cnt;
        const stack = playerInv.getSlot(s);
        if (stack && isWaterBottle(stack)) items.waterBottleCount = (items.waterBottleCount || 0) + cnt;
      }
    }
  } catch (e) { dlog('Player inv err: ' + e); }
  return items;
}

async function scanInventories() {
  const merged = {};
  const chestBlocks = World.findBlocksMatching(['minecraft:chest', 'minecraft:trapped_chest'], Math.ceil(CONFIG.scanRadius / 16));
  dlog('Scanning ' + chestBlocks.length + ' chests...');
  for (let i = 0; i < chestBlocks.length; i++) {
    const chestItems = await scanChestContents(chestBlocks[i]);
    for (const [id, cnt] of Object.entries(chestItems)) {
      if (id === 'waterBottleCount') continue;
      merged[id] = (merged[id] || 0) + cnt;
    }
    merged.waterBottleCount = (merged.waterBottleCount || 0) + (chestItems.waterBottleCount || 0);
  }
  const playerItems = scanPlayerInventory();
  for (const [id, cnt] of Object.entries(playerItems)) {
    if (id === 'waterBottleCount') continue;
    merged[id] = (merged[id] || 0) + cnt;
  }
  merged.waterBottleCount = (merged.waterBottleCount || 0) + (playerItems.waterBottleCount || 0);
  dlog('Total unique items: ' + Object.keys(merged).length);
  return merged;
}

async function getAvailableIngredients() {
  return await scanInventories();
}

function ingredientLabel(itemId) {
  for (const [k, v] of Object.entries(INGREDIENTS)) {
    if (v === itemId) return k.replace(/_/g, ' ');
  }
  return itemId.split(':').pop().replace(/_/g, ' ');
}

function getIngredientCount(available, itemId) {
  return available[itemId] || 0;
}

function isWaterBottle(stack) {
  try {
    if (!stack || stack.getItemId() !== 'minecraft:potion') return false;
    const nbt = stack.getNbt();
    if (nbt) {
      if (typeof nbt.getString === 'function') return nbt.getString('potion_contents') === 'minecraft:water';
      if (typeof nbt.get === 'function') { const pc = nbt.get('potion_contents'); return pc && pc.toString() === 'minecraft:water'; }
      return nbt.potion_contents === 'minecraft:water';
    }
    return false;
  } catch (e) { return false; }
}

async function loadFuel(bs) {
  try {
    const fuel = bs.getFuelCount ? bs.getFuelCount() : -1;
    dlog('Fuel: ' + fuel + '/20');
    if (fuel >= CONFIG.fuelThreshold) return true;
    for (let r = 0; r < CONFIG.maxRetries; r++) {
      const blaze = bs.findItem('minecraft:blaze_powder');
      if (!blaze || blaze.length === 0) {
        if (r < CONFIG.maxRetries - 1) { await waitTicks(4); continue; }
        elog('No blaze powder after ' + CONFIG.maxRetries + ' retries'); return false;
      }
      dlog('Refueling...');
      bs.click(blaze[0]); await waitMs(randomDelay());
      bs.click(4); await waitMs(randomDelay());
      return true;
    }
    return false;
  } catch (e) { elog('Fuel: ' + e); return false; }
}

async function loadBottles(inv) {
  dlog('Loading bottles...');
  try {
    const size = inv.getSize ? inv.getSize() : 41;
    const hotbarStart = Math.max(0, size - 9);
    let loaded = 0;
    for (let s = hotbarStart; s < size && loaded < 3; s++) {
      const stack = inv.getSlot(s);
      if (stack && isWaterBottle(stack)) {
        inv.click(s); await waitMs(randomDelay());
        inv.click(loaded); await waitMs(randomDelay());
        loaded++;
      }
    }
    if (loaded === 0) { elog('No water bottles in hotbar'); return false; }
    dlog('Loaded ' + loaded + ' bottles');
    return true;
  } catch (e) { elog('Bottles: ' + e); return false; }
}

async function loadIngredient(bs, itemId) {
  try {
    for (let r = 0; r < CONFIG.maxRetries; r++) {
      const slots = bs.findItem(itemId);
      if (!slots || slots.length === 0) {
        if (r < CONFIG.maxRetries - 1) { await waitTicks(4); continue; }
        elog('Missing: ' + itemId + ' after ' + CONFIG.maxRetries + ' retries'); return false;
      }
      bs.click(slots[0]); await waitMs(randomDelay());
      bs.click(3); await waitMs(randomDelay());
      return true;
    }
    return false;
  } catch (e) { elog('Ingredient: ' + e); return false; }
}

async function extractPotions(inv) {
  try { for (let s = 0; s < 3; s++) { inv.quick(s); await waitMs(randomDelay()); } return true; }
  catch (e) { elog('Extract: ' + e); return false; }
}

async function findAndOpenStand() {
  if (!await scanBlocks() || scannedStands.length === 0) { elog('No stands in range'); return null; }
  for (let i = 0; i < Math.min(scannedStands.length, 5); i++) {
    if (!scannedStands || i >= scannedStands.length) { dlog('Stand removed during open retry'); break; }
    const inv = await openStand(scannedStands[i]);
    if (inv) return inv;
    await waitTicks(10);
  }
  elog('Could not open any stand'); return null;
}

function initHud() {
  try {
    const hud = Hud.createDraw2D();
    hud.setOnInit(function(d) {
      hudElements = {};
      hudElements.title = d.addText('§bAutoPotion §7v' + AUTO_POTION_VERSION, CONFIG.hudX, CONFIG.hudY, 0x55FFFF, true, 1.5, 0);
      hudElements.state = d.addText('State: IDLE', CONFIG.hudX, CONFIG.hudY + 20, 0xFFFFFF, true, 1.0, 0);
      hudElements.queue = d.addText('Queue: 0', CONFIG.hudX, CONFIG.hudY + 35, 0xFFFFFF, true, 1.0, 0);
      hudElements.task = d.addText('Task: none', CONFIG.hudX, CONFIG.hudY + 50, 0xFFFFFF, true, 1.0, 0);
      hudElements.fuel = d.addText('Fuel: --', CONFIG.hudX, CONFIG.hudY + 65, 0xFFFFFF, true, 1.0, 0);
      hudElements.progress = d.addText('', CONFIG.hudX, CONFIG.hudY + 80, 0xFFFFFF, true, 1.0, 0);
      hudElements.auto = d.addText('Auto: OFF', CONFIG.hudX, CONFIG.hudY + 95, 0xFFFFFF, true, 1.0, 0);
    });
    hud.register();
    slog('HUD initialized');
  } catch (e) { elog('HUD init: ' + e); }
}

function updateHud(state) {
  if (!hudElements || !hudVisible) return;
  try {
    if (hudElements.state) hudElements.state.setText('§fState: §e' + (state || currentState));
    if (hudElements.queue) hudElements.queue.setText('§fQueue: §e' + taskQueue.length);
    if (hudElements.task) hudElements.task.setText('§fTask: §e' + (currentTask ? currentTask.potionName : 'none'));
    if (hudElements.auto) {
      const autoLabel = autoMode ? '§aON §7(' + autoTargets.length + ')' : '§cOFF';
      hudElements.auto.setText('§fAuto: ' + autoLabel);
    }
  } catch (e) {}
}

function updateHudProgress(remaining, maxTicks) {
  if (!hudElements || !hudElements.progress) return;
  try {
    if (maxTicks <= 0) { hudElements.progress.setText(''); return; }
    const pct = Math.max(0, Math.min(100, Math.round((1 - remaining / maxTicks) * 100)));
    const bars = Math.round(pct / 10);
    const bar = '§a' + '█'.repeat(bars) + '§7' + '░'.repeat(10 - bars);
    hudElements.progress.setText('§fBrew: ' + bar + ' §e' + pct + '%');
  } catch (e) {}
}

function updateHudFuel(count) {
  if (!hudElements || !hudElements.fuel) return;
  try {
    const color = count >= CONFIG.fuelThreshold ? '§a' : '§c';
    hudElements.fuel.setText('§fFuel: ' + color + count + '/20');
  } catch (e) {}
}

async function simulateBrew(potionName) {
  currentState = State.SIMULATE;
  const target = findRecipe(potionName);
  if (!target) { elog('Unknown: "' + potionName + '"'); currentState = State.IDLE; return; }
  const recipe = TREES[target];
  if (!recipe || recipe.length === 0) { elog('No path for ' + potionName); currentState = State.IDLE; return; }
  const available = await getAvailableIngredients();
  Chat.log('§e=== Simulate: ' + potionName + ' (' + recipe.length + ' steps) ===');
  let allGood = true;
  for (let i = 0; i < recipe.length; i++) {
    const step = recipe[i];
    const have = getIngredientCount(available, step.ing);
    const icon = have > 0 ? '§a✓' : '§c✗';
    const detail = have > 0 ? '§a' + have + ' available' : '§cMISSING';
    Chat.log('  §fStep ' + (i + 1) + ': ' + icon + ' ' + ingredientLabel(step.ing) + ' — ' + detail + ' §7→ ' + step.lbl);
    if (have <= 0) allGood = false;
  }
  const waterCount = available.waterBottleCount || 0;
  const waterIcon = waterCount >= 3 ? '§a✓' : '§c✗';
  Chat.log('  §fBottles: ' + waterIcon + ' §e' + waterCount + ' §7water bottles in inventory');
  const fuelCount = getIngredientCount(available, 'minecraft:blaze_powder');
  const fuelIcon = fuelCount > 0 ? '§a✓' : '§c✗';
  Chat.log('  §fFuel: ' + fuelIcon + ' §e' + fuelCount + ' §7blaze powder');
  Chat.log(allGood ? '§a→ All ingredients available! Ready to brew.' : '§c→ Missing ingredients. Gather them first.');
  currentState = State.IDLE;
  updateHud();
}

async function verifyAllRecipes() {
  currentState = State.SIMULATE;
  const available = await getAvailableIngredients();
  Chat.log('§e=== Verify All Recipes ===');
  Chat.log('§7Scanning inventories... found ' + Object.keys(available).length + ' item types');
  let brewable = 0;
  const allRecipeNames = {};
  for (const [alias, potionId] of Object.entries(ALIASES)) {
    if (TREES[potionId] && !allRecipeNames[potionId]) {
      allRecipeNames[potionId] = alias;
    }
  }
  for (const [potionId, alias] of Object.entries(allRecipeNames)) {
    const recipe = TREES[potionId];
    if (!recipe || recipe.length === 0) continue;
    let canBrew = true;
    let missingList = [];
    for (const step of recipe) {
      if (getIngredientCount(available, step.ing) <= 0) {
        canBrew = false;
        missingList.push(ingredientLabel(step.ing));
      }
    }
    if ((available.waterBottleCount || 0) < 3) {
      canBrew = false;
      if (missingList.length === 0 || missingList[missingList.length - 1] !== 'Water Bottle') missingList.push('Water Bottles');
    }
    const icon = canBrew ? '§a✓' : '§c✗';
    const detail = canBrew ? '§aBREWABLE' : '§cMissing: §7' + missingList.join(', ');
    Chat.log('  ' + icon + ' §e' + alias.padEnd(20) + ' ' + detail);
    if (canBrew) brewable++;
  }
  Chat.log('§e=== Result: §a' + brewable + ' §epotions brewable ===');
  currentState = State.IDLE;
  updateHud();
}

async function autoModeLoop() {
  if (!autoMode) return;
  if (currentState !== State.IDLE) return;
  currentState = State.AUTO_SCAN;
  updateHud();
  dlog('Auto-scan tick...');
  const available = await getAvailableIngredients();
  let queued = 0;
  for (const potionId of autoTargets) {
    const recipe = TREES[potionId];
    if (!recipe || recipe.length === 0) continue;
    let canBrew = true;
    for (const step of recipe) {
      if (getIngredientCount(available, step.ing) <= 0) { canBrew = false; break; }
    }
    if ((available.waterBottleCount || 0) < 3) canBrew = false;
    if (canBrew) {
      const name = Object.keys(ALIASES).find(a => ALIASES[a] === potionId) || potionId;
      const alreadyQueued = taskQueue.some(t => t.potionName === name);
      if (!alreadyQueued) {
        taskQueue.push({ potionName: name });
        slog('Auto-queued: ' + name);
        queued++;
      }
    }
  }
  if (queued > 0) slog('Auto-queued ' + queued + ' potion(s)');
  currentState = State.IDLE;
  updateHud();
  if (currentState === State.IDLE && taskQueue.length > 0) processQueue();
}

async function brewTask(task) {
  currentState = State.PARSING;
  updateHud();
  const target = findRecipe(task.potionName);
  if (!target) { elog('Unknown: "' + task.potionName + '"'); currentState = State.ERROR; updateHud(); return; }
  const recipe = TREES[target];
  if (!recipe || recipe.length === 0) { elog('No path for ' + task.potionName); currentState = State.ERROR; updateHud(); return; }

  slog('Starting: ' + task.potionName + ' (' + recipe.length + ' steps)');
  currentState = State.SCANNING;
  updateHud();
  const inv = await findAndOpenStand();
  if (!inv) { currentState = State.ERROR; updateHud(); return; }

  currentState = State.LOADING;
  updateHud();
  for (let i = 0; i < recipe.length; i++) {
    if (i === 0 || recipe[i].from === POTION_IDS.WATER_BOTTLE) {
      if (!await loadBottles(inv)) { elog('Bottle load failed'); currentState = State.ERROR; inv.close(); updateHud(); return; }
    }
    if (!await loadIngredient(inv, recipe[i].ing)) { elog('Ingredient step ' + (i + 1) + ' failed'); currentState = State.ERROR; inv.close(); updateHud(); return; }
    if (i === 0 && !await loadFuel(inv)) { elog('No fuel'); currentState = State.ERROR; inv.close(); updateHud(); return; }
    inv.close(); await waitTicks(4);
    if (!scannedStands || scannedStands.length === 0) {
      elog('Brewing stand lost during async operation');
      currentState = State.ERROR;
      return;
    }
    const wi = await openStand(scannedStands[0]);
    if (!wi) { elog('Lost stand'); currentState = State.ERROR; updateHud(); return; }
    currentState = State.BREWING;
    updateHud();
    const maxTicks = 500;
    for (let t = 0; t < maxTicks; t += CONFIG.brewCheckTicks) {
      Client.waitTick(CONFIG.brewCheckTicks);
      try {
        const rem = wi.getRemainingTicks ? wi.getRemainingTicks() : 0;
        updateHudProgress(rem, maxTicks);
        const fuelNow = wi.getFuelCount ? wi.getFuelCount() : 0;
        updateHudFuel(fuelNow);
        if (rem === 0) { dlog('Done'); break; }
        if (fuelNow <= 0 && t > 40) { elog('Fuel empty!'); const ok = await loadFuel(wi); if (!ok) { currentState = State.ERROR; wi.close(); updateHud(); return; } }
      } catch (e) {}
    }
    wi.close(); await waitTicks(4);
    if (i < recipe.length - 1) slog('Step ' + (i + 1) + '/' + recipe.length + ' done');
  }

  currentState = State.EXTRACTING;
  updateHud();
  if (!scannedStands || scannedStands.length === 0) {
    elog('Brewing stand lost during async operation');
    currentState = State.ERROR;
    return;
  }
  const fi = await openStand(scannedStands[0]);
  if (fi) { await extractPotions(fi); fi.close(); }
  currentState = State.COMPLETE;
  updateHud();
  slog('Done! Brewed ' + task.potionName);
}

async function processQueue() {
  while (currentState === State.IDLE && taskQueue.length > 0) {
    const task = taskQueue.shift(); currentTask = task;
    updateHud();
    try { await brewTask(task); }
    catch (e) { elog('Fatal: ' + e); currentState = State.ERROR; updateHud(); }
    currentTask = null; await waitTicks(20); currentState = State.IDLE;
    updateHud();
  }
}

function queueBrew(name) {
  if (!name || !name.trim()) { elog('Specify a potion. §7/ap list'); return; }
  if (!findRecipe(name)) { elog('Unknown: "' + name + '". /ap list'); return; }
  taskQueue.push({ potionName: name.toLowerCase().trim() });
  slog('Queued: ' + name + ' (#' + taskQueue.length + ')');
  updateHud();
  if (currentState === State.IDLE) processQueue();
}

JsMacros.on('SendMessage', JavaWrapper.methodToJava(async function(ev) {
  try {
    const m = ev.getMessage();
    if (!m.startsWith('/ap')) return;
    ev.cancel();
    const a = m.substring(3).trim();
    if (a === '') { Chat.log('§e/ap help §7for commands'); return; }
    if (a === 'list' || a === 'l') listPotions();
    else if (a === 'stop' || a === 'cancel') { taskQueue = []; autoMode = false; slog('Cleared & auto stopped'); updateHud(); }
    else if (a === 'status' || a === 's') { slog('State: ' + currentState + ' | Queue: ' + taskQueue.length + ' | Task: ' + (currentTask ? currentTask.potionName : 'none') + ' | Auto: ' + (autoMode ? 'ON' : 'OFF')); }
    else if (a === 'scan') scanBlocks().then(f => slog(f ? 'Found ' + scannedStands.length + ' stands' : 'No stands'));
    else if (a.startsWith('simulate ') || a.startsWith('sim ')) {
      const potion = a.replace(/^(simulate|sim)\s+/, '').trim();
      await simulateBrew(potion);
    }
    else if (a === 'verify' || a === 'v') await verifyAllRecipes();
    else if (a.startsWith('auto ')) {
      const arg = a.substring(5).trim();
      if (arg === 'stop' || arg === 'off') { autoMode = false; autoTargets = []; slog('Auto mode disabled'); updateHud(); }
      else if (arg === 'list') {
        if (!autoMode) { slog('Auto mode is OFF'); return; }
        slog('Auto targets (' + autoTargets.length + '):');
        autoTargets.forEach(id => {
          const name = Object.keys(ALIASES).find(a => ALIASES[a] === id) || id;
          Chat.log('  §e' + name);
        });
      }
      else {
        const names = arg.split(/\s+/);
        autoTargets = [];
        for (const n of names) {
          const resolved = findRecipe(n);
          if (resolved) autoTargets.push(resolved);
          else elog('Unknown: "' + n + '" (skipped)');
        }
        if (autoTargets.length > 0) {
          autoMode = true;
          autoLastScan = CONFIG.autoScanInterval;
          slog('Auto mode ON — targeting ' + autoTargets.length + ' potion(s)');
          updateHud();
        }
      }
    }
    else if (a === 'hud') { hudVisible = !hudVisible; slog('HUD ' + (hudVisible ? 'shown' : 'hidden')); }
    else if (a.startsWith('debug ')) {
      const arg = a.substring(6).trim();
      if (arg === 'on') { debugMode = true; CONFIG.debug = true; slog('Debug ON'); }
      else if (arg === 'off') { debugMode = false; CONFIG.debug = false; slog('Debug OFF'); }
      else slog('Usage: /ap debug on|off');
    }
    else if (a === 'help' || a === 'h') {
      Chat.log('§e/ap <potion> §7Brew a potion');
      Chat.log('§e/ap list §7Show potions');
      Chat.log('§e/ap stop §7Clear queue & auto');
      Chat.log('§e/ap status §7Show state');
      Chat.log('§e/ap scan §7Re-scan stands');
      Chat.log('§e/ap simulate <potion> §7Dry-run analysis');
      Chat.log('§e/ap verify §7Check all recipes vs inventory');
      Chat.log('§e/ap auto <p1> <p2> §7Auto-brew continuous');
      Chat.log('§e/ap auto stop §7Disable auto mode');
      Chat.log('§e/ap auto list §7Show auto targets');
      Chat.log('§e/ap hud §7Toggle HUD overlay');
      Chat.log('§e/ap debug on|off §7Toggle verbose log');
    } else queueBrew(a);
  } catch (e) { elog('Cmd: ' + e); }
}));

JsMacros.on('Tick', JavaWrapper.methodToJava(async function() {
  try {
    updateHud();
    if (autoMode) {
      autoLastScan++;
      if (autoLastScan >= CONFIG.autoScanInterval) {
        autoLastScan = 0;
        await autoModeLoop();
      }
    }
  } catch (e) {}
}));

initHud();
slog('AutoPotion v' + AUTO_POTION_VERSION + ' loaded — §e/ap help');
