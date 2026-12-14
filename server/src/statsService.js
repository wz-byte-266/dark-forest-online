import fs from 'fs';
import path from 'path';
import { randomInt } from 'node:crypto';
import { fileURLToPath } from 'url';
import { NSFW_WALLPAPERS } from '../../client/src/data/nsfwWallpapers.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const STATS_FILE = process.env.STATS_FILE
  ? path.resolve(process.env.STATS_FILE)
  : path.resolve(__dirname, '../data/stats.json');
const CHECK_IN_REWARD = 10;
const DAY_MS = 24 * 60 * 60 * 1000;
const BEIJING_OFFSET_MS = 8 * 60 * 60 * 1000;

export const ENDING_META = {
  solo: {
    key: 'solo',
    label: '黑暗森林独赢',
    icon: '🏆',
    natural: true,
    description: '仅剩一名文明幸存到最后',
  },
  deterrence: {
    key: 'deterrence',
    label: '威慑平衡',
    icon: '⚖️',
    natural: true,
    description: '执剑人威慑生效，双方妥协达成共同胜利',
  },
  peace: {
    key: 'peace',
    label: '星际和谈',
    icon: '🕊️',
    natural: true,
    description: '双方签署和谈协议，握手言和共同胜利',
  },
  eternal_darkness: {
    key: 'eternal_darkness',
    label: '永恒黑暗',
    icon: '🌌',
    natural: true,
    description: '所有文明均已覆灭，无玩家存活',
  },
  manual: {
    key: 'manual',
    label: '手动结束',
    icon: '🏁',
    natural: false,
    description: '由主持人手动结束对局进入复盘',
  },
};

export const ACHIEVEMENTS_CATALOG = [
  {
    id: 'dark_forest_veteran',
    name: '宇宙老兵',
    icon: '📡',
    rarity: 'common',
    description: '累计完成 5 局完整对局',
    check: (p) => p.gamesPlayed >= 5,
  },
  {
    id: 'ten_games',
    name: '执剑常客',
    icon: '⚔️',
    rarity: 'rare',
    description: '累计完成 15 局完整对局',
    check: (p) => p.gamesPlayed >= 15,
  },
  {
    id: 'cosmic_legend',
    name: '跨纪元文明',
    icon: '🛸',
    rarity: 'epic',
    description: '累计完成 30 局完整对局',
    check: (p) => p.gamesPlayed >= 30,
  },
  {
    id: 'lone_survivor',
    name: '黑暗猎手',
    icon: '👑',
    rarity: 'rare',
    description: '累计以「黑暗森林独赢」获胜 3 次',
    check: (p) => p.soloWins >= 3,
  },
  {
    id: 'forest_lord',
    name: '森林霸主',
    icon: '🌌',
    rarity: 'epic',
    description: '累计获得 5 次胜利',
    check: (p) => p.wins >= 5,
  },
  {
    id: 'stellar_sovereign',
    name: '恒星主宰',
    icon: '🌟',
    rarity: 'legendary',
    description: '累计获得 15 次胜利',
    check: (p) => p.wins >= 15,
  },
  {
    id: 'deterrence_master',
    name: '威慑大师',
    icon: '⚖️',
    rarity: 'epic',
    description: '累计通过「威慑平衡」达成共同胜利 3 次',
    check: (p) => p.deterrenceWins >= 3,
  },
  {
    id: 'cosmic_diplomat',
    name: '星际外交官',
    icon: '🕊️',
    rarity: 'epic',
    description: '累计通过「星际和谈」达成共同胜利 3 次',
    check: (p) => p.peaceWins >= 3,
  },
  {
    id: 'deaths_end',
    name: '死神永生',
    icon: '🕳️',
    rarity: 'epic',
    description: '累计亲历「永恒黑暗」结局 3 次',
    check: (p) => p.eternalDarknessGames >= 3,
  },
  {
    id: 'cleaner',
    name: '无情清理者',
    icon: '💥',
    rarity: 'rare',
    description: '累计淘汰 10 名其他玩家',
    check: (p) => p.eliminations >= 10,
  },
  {
    id: 'dimensional_artist',
    name: '二向箔收藏家',
    icon: '📄',
    rarity: 'epic',
    description: '累计打出 5 次「降维打击」',
    check: (p) => p.dimensionalUsed >= 5,
  },
  {
    id: 'honest_civilization',
    name: '光明同盟',
    icon: '🤝',
    rarity: 'rare',
    description: '累计打出 15 次合作广播',
    check: (p) => p.coopPlayed >= 15,
  },
  {
    id: 'master_wallfacer',
    name: '面壁影帝',
    icon: '🎭',
    rarity: 'epic',
    description: '累计打出 10 次伪装广播',
    check: (p) => p.disguisePlayed >= 10,
  },
  {
    id: 'dyson_architect',
    name: '星际基建狂魔',
    icon: '🏗️',
    rarity: 'rare',
    description: '累计建造 25 座建筑',
    check: (p) => p.buildingsBuilt >= 25,
  },
  {
    id: 'black_domain_survivor',
    name: '低光速文明',
    icon: '🛡️',
    rarity: 'epic',
    description: '累计激活 5 次「黑域」',
    check: (p) => p.blackDomainActivated >= 5,
  },
];

const ACHIEVEMENT_BY_ID = new Map(ACHIEVEMENTS_CATALOG.map((a) => [a.id, a]));

export const POINTS_CONFIG = {
  baseCompletion: 20,
  bonuses: {
    solo: { amount: 100, label: '黑暗森林独赢' },
    deterrence: { amount: 70, label: '威慑平衡双赢' },
    eternal_darkness_last: { amount: 45, label: '全灭末位幸存' },
    peace: { amount: 30, label: '星际和谈双赢' },
  },
};

export const DEFAULT_EQUIPPED_COSMETICS = {
  theme: 'theme_default',
  card: 'card_default',
  profile: 'profile_default',
};

export const COSMETICS_CATALOG = [
  ...NSFW_WALLPAPERS.map(({ id, name }) => ({ id, name, type: 'theme', nsfw: true })),
  {
    id: 'theme_crow_and_church',
    type: 'theme',
    name: '鸦与教堂',
    limited: true,
  },
  {
    id: 'theme_you_in_the_crowd',
    type: 'theme',
    name: '人群中的你',
    limited: true,
  },
  {
    id: 'theme_lan_zhi_wo_chun',
    type: 'theme',
    name: '兰枝卧春',
    limited: true,
  },
  {
    id: 'theme_zhi_fei_ji',
    type: 'theme',
    name: '纸飞机',
    limited: true,
  },
  {
    id: 'theme_jian_guo_lu_hua',
    type: 'theme',
    name: '剑过芦花',
    limited: true,
  },
  {
    id: 'theme_yi_ren_du_yin',
    type: 'theme',
    name: '一人独饮',
    limited: true,
  },
  {
    id: 'theme_da_zhen_tan',
    type: 'theme',
    name: '大侦探',
    limited: true,
  },
  {
    id: 'theme_bie_pa_wo_shi_hao_ren',
    type: 'theme',
    name: '别怕我是好人',
    limited: true,
  },
  {
    id: 'theme_yue_liang_zhi_xia',
    type: 'theme',
    name: '月亮之下',
    limited: true,
  },
  {
    id: 'theme_zhai_men',
    type: 'theme',
    name: '窄门',
    limited: true,
  },
  {
    id: 'theme_huang_hun_zai_jian',
    type: 'theme',
    name: '黄昏与最后一次再见',
    price: 99,
  },
  {
    id: 'theme_fei_qi_hua_fang',
    type: 'theme',
    name: '废弃花房中的独奏',
    price: 99,
  },
  {
    id: 'theme_xue_shan_tan_ce',
    type: 'theme',
    name: '雪山探测',
    price: 99,
  },
  {
    id: 'theme_xue_zhong_zhe_mei',
    type: 'theme',
    name: '雪中折梅',
    price: 99,
  },
  {
    id: 'theme_video_test',
    type: 'theme',
    name: '空白の动态壁纸',
    description: '横竖屏适配，静音循环播放。',
    price: 99,
  },
  {
    id: 'theme_mihu',
    type: 'theme',
    name: '迷糊',
    price: 66,
  },
  {
    id: 'theme_liangxiao',
    type: 'theme',
    name: '凉洨',
    price: 66,
  },
  {
    id: 'theme_kongbai',
    type: 'theme',
    name: '空白',
    price: 66,
  },
  {
    id: 'theme_qian',
    type: 'theme',
    name: '七安',
    price: 66,
  },
  {
    id: 'theme_macaron_day',
    type: 'theme',
    name: '马卡龙晴空',
    description: '薄荷绿、蜜桃粉与丁香紫，搭配轻拟态按键和星球的日间界面。',
    price: 99,
  },
  {
    id: 'theme_shattered_night',
    type: 'theme',
    name: '坠红缘',
    description: '高楼，碎窗，与指尖红线',
    price: 99,
  },
  {
    id: DEFAULT_EQUIPPED_COSMETICS.theme,
    type: 'theme',
    name: '黑暗森林',
    description: '原始深空渐变与青蓝界面。',
    price: 0,
  },
  {
    id: 'card_droplet',
    type: 'card',
    name: '浮光水滴',
    description: '凸起的透明水滴与冷银反光。仅自己能看到手牌外观。',
    price: 20,
  },
  {
    id: 'card_smoke',
    type: 'card',
    name: '烟晶',
    description: '半透明烟灰与抛光切面。',
    price: 20,
  },
  {
    id: 'card_silver',
    type: 'card',
    name: '镜银',
    description: '冷银色的镜面反光。',
    price: 20,
  },
  {
    id: 'card_porcelain',
    type: 'card',
    name: '白瓷',
    description: '暖白釉面与柔和的立体边缘。',
    price: 20,
  },
  {
    id: 'card_frost',
    type: 'card',
    name: '磨砂晶体',
    description: '半透明的柔雾晶面。',
    price: 20,
  },
  {
    id: 'card_obsidian',
    type: 'card',
    name: '黑曜石',
    description: '深黑石面与锐利切面。',
    price: 20,
  },
  {
    id: 'card_holo',
    type: 'card',
    name: '全息晶片',
    description: '半透明晶面映出彩色反光。',
    price: 20,
  },
  {
    id: DEFAULT_EQUIPPED_COSMETICS.card,
    type: 'card',
    name: '默认手牌',
    description: '经典战术卡面。',
    price: 0,
  },
  {
    id: 'profile_window',
    type: 'profile',
    name: '星窗',
    description: '从舷窗望见远处的星云。',
    price: 20,
  },
  {
    id: 'profile_eclipse',
    type: 'profile',
    name: '蚀',
    description: '暗影边缘泛起暖色光晕。',
    price: 20,
  },
  {
    id: 'profile_observe',
    type: 'profile',
    name: '观测之外',
    description: '四角带有观测框标记。',
    price: 20,
  },
  {
    id: 'profile_orbit',
    type: 'profile',
    name: '流光',
    description: '随机掠过的流星点亮夜空。',
    price: 20,
  },
  {
    id: DEFAULT_EQUIPPED_COSMETICS.profile,
    type: 'profile',
    name: '默认名片',
    description: '经典玩家名片。',
    price: 0,
  },
];

const COSMETIC_BY_ID = new Map(COSMETICS_CATALOG.map((item) => [item.id, item]));
const THEME_POOL = COSMETICS_CATALOG.filter((item) =>
  item.type === 'theme' && !item.limited && !item.nsfw && item.id !== DEFAULT_EQUIPPED_COSMETICS.theme);
const LIMITED_THEMES = COSMETICS_CATALOG.filter((item) => item.type === 'theme' && item.limited && !item.nsfw);
const NSFW_THEMES = COSMETICS_CATALOG.filter((item) => item.type === 'theme' && item.nsfw);
const THEME_DRAW_COST = 1;
const THEME_DRAW_COUNTS = [1, 10];
const THEME_HISTORY_LIMIT = 50;
const PERMANENT_PITY = { hardPity: 65, softPity: 51, increase: 65 };
const LIMITED_PITY = { hardPity: 90, softPity: 81, increase: 600 };

const WALLPAPER_POOLS = new Map([
  ['permanent', { key: 'themePool', targets: THEME_POOL, pity: PERMANENT_PITY }],
  ['limited', { key: 'limitedThemePool', targets: LIMITED_THEMES, pity: LIMITED_PITY }],
  ['nsfw', { key: 'nsfwThemePool', targets: NSFW_THEMES, pity: LIMITED_PITY }],
]);

function themeDropChance(drawNumber, pity) {
  if (drawNumber >= pity.hardPity) return 10000;
  return 50 + Math.max(0, drawNumber - pity.softPity + 1) * pity.increase;
}

function buildThemePoolProfile(saved, pity = PERMANENT_PITY) {
  const misses = saved?.misses ?? 0;
  const history = saved?.history ?? [];
  return {
    targetId: saved?.targetId ?? '',
    misses,
    guaranteed: saved?.guaranteed ?? false,
    vouchers: saved?.vouchers ?? 0,
    nextDropPercent: themeDropChance(misses + 1, pity) / 100,
    lastHit: saved?.lastHit ?? history.findLast((batch) => batch.hits.length)?.hits.at(-1) ?? null,
    history: history.slice(-THEME_HISTORY_LIMIT),
  };
}

function createInitialData() {
  return {
    version: 1,
    totalGames: 0,
    naturalGames: 0,
    endings: {
      solo: 0,
      deterrence: 0,
      peace: 0,
      eternal_darkness: 0,
      manual: 0,
    },
    players: {},
    bombDeposits: {},
    recentMatches: [],
  };
}

function ensureStoreShape(raw) {
  const base = createInitialData();
  if (!raw || typeof raw !== 'object') return base;
  return {
    version: 1,
    totalGames: Number(raw.totalGames) || 0,
    naturalGames: Number(raw.naturalGames) || 0,
    endings: {
      ...base.endings,
      ...(raw.endings && typeof raw.endings === 'object' ? raw.endings : {}),
    },
    players: raw.players && typeof raw.players === 'object' ? raw.players : {},
    bombDeposits: raw.bombDeposits ?? {},
    dailyDrawings: raw.dailyDrawings,
    recentMatches: Array.isArray(raw.recentMatches) ? raw.recentMatches.slice(0, 30) : [],
  };
}

let store = loadStore();

function loadStore() {
  try {
    if (!fs.existsSync(STATS_FILE)) {
      return createInitialData();
    }
    const text = fs.readFileSync(STATS_FILE, 'utf-8');
    if (!text.trim()) return createInitialData();
    return ensureStoreShape(JSON.parse(text));
  } catch (err) {
    console.error('⚠️ 读取持久化战绩文件失败，已使用空数据启动:', err.message);
    return createInitialData();
  }
}

function saveStore(nextStore = store) {
  try {
    const dir = path.dirname(STATS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpFile = `${STATS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(nextStore, null, 2), 'utf-8');
    fs.renameSync(tmpFile, STATS_FILE);
    return true;
  } catch (err) {
    console.error('⚠️ 保存持久化战绩文件失败:', err.message);
    return false;
  }
}

function persistShopRecord(record, bombDeposits = store.bombDeposits, dailyDrawings = store.dailyDrawings) {
  const nextStore = {
    ...store,
    players: { ...store.players, [record.key]: record },
    bombDeposits,
    dailyDrawings,
  };
  if (!saveStore(nextStore)) return false;
  store = nextStore;
  return true;
}

function ensurePlayerCosmetics(rec) {
  if (typeof rec.points !== 'number' || Number.isNaN(rec.points)) rec.points = 0;
  if (typeof rec.totalPointsEarned !== 'number' || Number.isNaN(rec.totalPointsEarned)) {
    rec.totalPointsEarned = rec.points;
  }
  if (!Array.isArray(rec.unlockedCosmetics)) {
    rec.unlockedCosmetics = [];
  }
  for (const defId of Object.values(DEFAULT_EQUIPPED_COSMETICS)) {
    if (!rec.unlockedCosmetics.includes(defId)) {
      rec.unlockedCosmetics.push(defId);
    }
  }
  if (!rec.equippedCosmetics || typeof rec.equippedCosmetics !== 'object') {
    rec.equippedCosmetics = { ...DEFAULT_EQUIPPED_COSMETICS };
  } else {
    rec.equippedCosmetics = {
      theme: rec.equippedCosmetics.theme || DEFAULT_EQUIPPED_COSMETICS.theme,
      card: rec.equippedCosmetics.card || DEFAULT_EQUIPPED_COSMETICS.card,
      profile: rec.equippedCosmetics.profile || DEFAULT_EQUIPPED_COSMETICS.profile,
    };
  }
}

function createPlayerRecord(cleanName, key) {
  return {
    key,
    nickname: cleanName,
    gamesPlayed: 0,
    wins: 0,
    soloWins: 0,
    jointWins: 0,
    deterrenceWins: 0,
    peaceWins: 0,
    eternalDarknessGames: 0,
    eliminations: 0,
    buildingsBuilt: 0,
    dimensionalUsed: 0,
    coopPlayed: 0,
    disguisePlayed: 0,
    blackDomainActivated: 0,
    points: 0,
    totalPointsEarned: 0,
    unlockedCosmetics: [...Object.values(DEFAULT_EQUIPPED_COSMETICS)],
    equippedCosmetics: { ...DEFAULT_EQUIPPED_COSMETICS },
    achievements: [],
    lastPlayedAt: null,
  };
}

function getOrCreatePlayerRecord(nickname) {
  const cleanName = String(nickname || '').trim();
  const key = cleanName.toLowerCase();
  if (!Object.hasOwn(store.players, key)) {
    Object.defineProperty(store.players, key, {
      value: createPlayerRecord(cleanName, key),
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  const rec = store.players[key];
  rec.nickname = cleanName; // 保持最新显示昵称
  if (!Array.isArray(rec.achievements)) rec.achievements = [];
  ensurePlayerCosmetics(rec);
  return rec;
}

export function getPointsBalance(nickname) {
  const key = nickname.trim().toLowerCase();
  return Object.hasOwn(store.players, key) ? store.players[key].points || 0 : 0;
}

function getCheckInStatus(record, now) {
  const beijingTime = now + BEIJING_OFFSET_MS;
  const date = new Date(beijingTime).toISOString().slice(0, 10);
  return {
    date,
    claimed: record?.lastCheckInDate === date,
    reward: CHECK_IN_REWARD,
    refreshInMs: DAY_MS - beijingTime % DAY_MS,
  };
}

export function drawingBalance(nickname, now = Date.now()) {
  const key = nickname.trim().toLowerCase();
  const record = Object.hasOwn(store.players, key) ? store.players[key] : null;
  const { date, refreshInMs } = getCheckInStatus(record, now);
  const used = record?.drawing?.date === date ? record.drawing.used : 0;
  return { date, refreshInMs, used, points: record?.points ?? 0 };
}

export function roomDrawingCount(roomId, date) {
  const daily = store.dailyDrawings;
  return daily?.date === date && Object.hasOwn(daily.rooms, roomId) ? daily.rooms[roomId] : 0;
}

// Charge and update both daily counters in the same atomic write.
export function payForDrawing(nickname, { limit, roomId, roomLimit }, now = Date.now()) {
  const { date, used, points } = drawingBalance(nickname, now);
  const count = roomDrawingCount(roomId, date);
  if (roomLimit != null && count >= roomLimit) return '本房间今日生图次数已用完';
  if (used >= limit) return '今日次数已用完';
  if (points < 1) return '积分不足';
  const record = store.players[nickname.trim().toLowerCase()];
  const rooms = store.dailyDrawings?.date === date ? store.dailyDrawings.rooms : {};
  const daily = { date, rooms: { ...rooms, [roomId]: count + 1 } };
  const updated = { ...record, points: points - 1, drawing: { date, used: used + 1 } };
  if (!persistShopRecord(updated, store.bombDeposits, daily)) {
    return '积分保存失败';
  }
}

export function claimDailyCheckIn(nickname, now = Date.now()) {
  const cleanName = nickname.trim();
  if (!cleanName) return { error: '请先输入玩家昵称' };
  const key = cleanName.toLowerCase();
  const record = Object.hasOwn(store.players, key)
    ? store.players[key]
    : createPlayerRecord(cleanName, key);
  const dailyCheckIn = getCheckInStatus(record, now);
  if (dailyCheckIn.claimed) {
    return { ok: true, awarded: 0, points: record.points || 0, dailyCheckIn };
  }

  const points = (record.points || 0) + CHECK_IN_REWARD;
  const totalPointsEarned = (record.totalPointsEarned ?? (record.points || 0)) + CHECK_IN_REWARD;
  if (!Number.isSafeInteger(points) || !Number.isSafeInteger(totalPointsEarned)) {
    return { error: '积分超出有效范围' };
  }
  const updated = { ...record, points, totalPointsEarned, lastCheckInDate: dailyCheckIn.date };
  if (!persistShopRecord(updated)) return { error: '保存签到失败，请重试' };
  return { ok: true, awarded: CHECK_IN_REWARD, points, dailyCheckIn: { ...dailyCheckIn, claimed: true } };
}

export function adjustPlayerPoints(nickname, delta, { earned = false, bombId } = {}) {
  if (!Number.isSafeInteger(delta) || delta === 0) {
    return { error: '调整积分必须为非零整数' };
  }
  const points = getPointsBalance(nickname) + delta;
  if (points < 0) return { error: '扣减积分不能超过当前余额' };
  if (!Number.isSafeInteger(points)) return { error: '积分余额超出有效范围' };

  const cleanName = nickname.trim();
  const key = cleanName.toLowerCase();
  const record = Object.hasOwn(store.players, key)
    ? store.players[key]
    : createPlayerRecord(cleanName, key);
  const updated = {
    ...record,
    key,
    points,
    totalPointsEarned: (record.totalPointsEarned ?? (record.points || 0)) + (earned ? delta : 0),
  };
  const bombDeposits = bombId ? {
    ...store.bombDeposits,
    [bombId]: [...(store.bombDeposits[bombId] ?? []), { nickname, points: -delta }],
  } : store.bombDeposits;
  if (!persistShopRecord(updated, bombDeposits)) return { error: '保存积分失败，请重试' };
  return { ok: true };
}

export function holdGameEntryFees(gameId, fees) {
  return awardGamePoints(fees.map(({ nickname, points }) => ({ nickname, points: -points })),
    { earned: false, bombId: gameId, entryFees: fees });
}

export function awardGamePoints(awards, { earned = true, bombId, entryFees } = {}) {
  if (!awards.length && !bombId) return true;
  const players = { ...store.players };
  for (const { nickname, points, earned: countsAsEarned = earned } of awards) {
    const key = nickname.trim().toLowerCase();
    const record = Object.hasOwn(players, key)
      ? players[key]
      : createPlayerRecord(nickname, key);
    const balance = (record.points || 0) + points;
    const total = (record.totalPointsEarned ?? (record.points || 0)) + (countsAsEarned ? points : 0);
    if (!Number.isSafeInteger(balance) || !Number.isSafeInteger(total) || (entryFees && balance < 0)) return false;
    Object.defineProperty(players, key, {
      value: { ...record, points: balance, totalPointsEarned: total },
      configurable: true,
      enumerable: true,
      writable: true,
    });
  }
  const bombDeposits = { ...store.bombDeposits };
  if (entryFees) bombDeposits[bombId] = entryFees;
  else if (bombId) delete bombDeposits[bombId];
  const nextStore = { ...store, players, bombDeposits };
  if (!saveStore(nextStore)) return false;
  store = nextStore;
  return true;
}

export const awardRoulettePoints = awardGamePoints;

// Active rounds live in memory. Refund any unsettled entry fees after a restart.
for (const [bombId, deposits] of Object.entries(store.bombDeposits)) {
  if (!awardGamePoints(deposits, { earned: false, bombId })) {
    console.error('小游戏入场积分退款保存失败', bombId);
  }
}

/**
 * 在对局结束时记录统计数据、积分结算与成就解锁
 * @param {object} room
 * @param {'solo'|'deterrence'|'peace'|'eternal_darkness'|'manual'} endingType
 */
export function recordMatchResult(room, endingType) {
  const meta = ENDING_META[endingType] || ENDING_META.manual;
  const now = Date.now();

  store.totalGames += 1;
  store.endings[meta.key] = (store.endings[meta.key] || 0) + 1;

  const winnerIds = new Set((room.winnerInfo?.winners || []).map((w) => w.id));
  const unlockedByPlayer = [];
  const pointsAwarded = [];

  if (meta.natural) {
    store.naturalGames += 1;
    const maxElimBatch =
      meta.key === 'eternal_darkness'
        ? Math.max(0, ...(room.players || []).map((pl) => pl.eliminationBatch || 0))
        : 0;

    for (const p of room.players || []) {
      if (p.isBot) continue;
      const rec = getOrCreatePlayerRecord(p.nickname);
      const isWinner = winnerIds.has(p.id);
      const ms = p.matchStats || {};

      rec.gamesPlayed += 1;
      rec.lastPlayedAt = now;
      rec.eliminations += ms.eliminations || 0;
      rec.buildingsBuilt += ms.buildingsBuilt || 0;
      rec.dimensionalUsed += ms.dimensionalUsed || 0;
      rec.coopPlayed += ms.coopPlayed || 0;
      rec.disguisePlayed += ms.disguisePlayed || 0;
      rec.blackDomainActivated += ms.blackDomainActivated || 0;

      if (isWinner) {
        rec.wins += 1;
        if (meta.key === 'solo') rec.soloWins += 1;
        if (meta.key === 'deterrence') {
          rec.jointWins += 1;
          rec.deterrenceWins += 1;
        }
        if (meta.key === 'peace') {
          rec.jointWins += 1;
          rec.peaceWins += 1;
        }
      }
      if (meta.key === 'eternal_darkness') {
        rec.eternalDarknessGames += 1;
      }

      // 终局积分结算（手动结束不给分）
      const base = POINTS_CONFIG.baseCompletion;
      let bonus = 0;
      let bonusLabel = null;
      if (isWinner && POINTS_CONFIG.bonuses[meta.key]) {
        bonus = POINTS_CONFIG.bonuses[meta.key].amount;
        bonusLabel = POINTS_CONFIG.bonuses[meta.key].label;
      } else if (
        meta.key === 'eternal_darkness' &&
        maxElimBatch > 0 &&
        (p.eliminationBatch || 0) === maxElimBatch
      ) {
        bonus = POINTS_CONFIG.bonuses.eternal_darkness_last.amount;
        bonusLabel = POINTS_CONFIG.bonuses.eternal_darkness_last.label;
      }
      const totalEarned = base + bonus;
      rec.points += totalEarned;
      rec.totalPointsEarned += totalEarned;
      pointsAwarded.push({
        playerId: p.id,
        nickname: rec.nickname,
        base,
        bonus,
        bonusLabel,
        totalEarned,
        balance: rec.points,
      });

      const existingIds = new Set(rec.achievements.map((a) => a.id));
      const matchCtx = {
        ...ms,
        isWinner,
        aliveAtEnd: Boolean(p.alive),
        endingType: meta.key,
      };

      const newlyUnlocked = [];
      for (const ach of ACHIEVEMENTS_CATALOG) {
        if (!existingIds.has(ach.id) && ach.check(rec, matchCtx)) {
          rec.achievements.push({ id: ach.id, unlockedAt: now });
          existingIds.add(ach.id);
          newlyUnlocked.push({
            id: ach.id,
            name: ach.name,
            icon: ach.icon,
            rarity: ach.rarity,
            description: ach.description,
          });
        }
      }

      if (newlyUnlocked.length > 0) {
        unlockedByPlayer.push({
          playerId: p.id,
          nickname: rec.nickname,
          unlocked: newlyUnlocked,
        });
      }
    }
  }

  store.recentMatches.unshift({
    id: room.matchId || `match_${now}`,
    roomId: room.roomId || 'default',
    endingType: meta.key,
    endingLabel: meta.label,
    endingIcon: meta.icon,
    natural: meta.natural,
    roundNumber: room.roundNumber || 1,
    playerCount: (room.players || []).length,
    winners: (room.winnerInfo?.winners || []).map((w) => w.nickname),
    players: (room.players || []).map((p) => p.nickname),
    message: room.winnerInfo?.message || '',
    endedAt: now,
  });
  if (store.recentMatches.length > 30) {
    store.recentMatches = store.recentMatches.slice(0, 30);
  }

  saveStore();
  return { unlockedByPlayer, pointsAwarded };
}

export function getStatsOverview() {
  const naturalEndingKeys = Object.values(ENDING_META)
    .filter((e) => e.natural)
    .map((e) => e.key);
  const distinctNaturalEndingsReached = naturalEndingKeys.filter(
    (k) => (store.endings[k] || 0) > 0
  ).length;
  const distinctAllEndingsReached = Object.keys(ENDING_META).filter(
    (k) => (store.endings[k] || 0) > 0
  ).length;

  const leaderboard = Object.values(store.players)
    .map((p) => {
      const unlockedDetails = (p.achievements || [])
        .map((a) => {
          const meta = ACHIEVEMENT_BY_ID.get(a.id);
          if (!meta) return null;
          return {
            id: meta.id,
            name: meta.name,
            icon: meta.icon,
            rarity: meta.rarity,
            description: meta.description,
            unlockedAt: a.unlockedAt,
          };
        })
        .filter(Boolean);

      return {
        key: p.key,
        nickname: p.nickname,
        gamesPlayed: p.gamesPlayed || 0,
        wins: p.wins || 0,
        winRate: p.gamesPlayed > 0 ? Math.round(((p.wins || 0) / p.gamesPlayed) * 100) : 0,
        soloWins: p.soloWins || 0,
        jointWins: p.jointWins || 0,
        deterrenceWins: p.deterrenceWins || 0,
        peaceWins: p.peaceWins || 0,
        eternalDarknessGames: p.eternalDarknessGames || 0,
        eliminations: p.eliminations || 0,
        buildingsBuilt: p.buildingsBuilt || 0,
        points: p.points || 0,
        achievements: unlockedDetails,
        achievementCount: unlockedDetails.length,
        lastPlayedAt: p.lastPlayedAt || null,
      };
    })
    .sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (b.winRate !== a.winRate) return b.winRate - a.winRate;
      if (b.gamesPlayed !== a.gamesPlayed) return b.gamesPlayed - a.gamesPlayed;
      return b.achievementCount - a.achievementCount;
    });

  return {
    totalGames: store.totalGames,
    naturalGames: store.naturalGames,
    endings: store.endings,
    endingMeta: ENDING_META,
    distinctNaturalEndingsReached,
    totalNaturalEndings: naturalEndingKeys.length,
    distinctAllEndingsReached,
    totalAchievementsCount: ACHIEVEMENTS_CATALOG.length,
    leaderboard,
    recentMatches: store.recentMatches,
  };
}

function buildPlayerShopProfile(cleanName, rec) {
  const pools = Object.fromEntries(Array.from(WALLPAPER_POOLS.values(), ({ key, pity }) =>
    [key, buildThemePoolProfile(rec?.[key], pity)]));
  if (!rec) {
    return {
      nickname: cleanName,
      points: 0,
      totalPointsEarned: 0,
      ...pools,
      unlockedCosmetics: [...Object.values(DEFAULT_EQUIPPED_COSMETICS)],
      equippedCosmetics: { ...DEFAULT_EQUIPPED_COSMETICS },
    };
  }
  ensurePlayerCosmetics(rec);
  return {
    nickname: rec.nickname || cleanName,
    points: rec.points || 0,
    totalPointsEarned: rec.totalPointsEarned || 0,
    ...pools,
    unlockedCosmetics: [...rec.unlockedCosmetics],
    equippedCosmetics: { ...rec.equippedCosmetics },
  };
}

export function getShopData(nickname = '') {
  const cleanName = String(nickname || '').trim();
  const key = cleanName.toLowerCase();
  const rec = key && Object.hasOwn(store.players, key) ? store.players[key] : null;
  return {
    catalog: COSMETICS_CATALOG,
    ...Object.fromEntries(Array.from(WALLPAPER_POOLS.values(), ({ key, targets, pity }) => [key, {
      itemIds: targets.map((item) => item.id),
      cost: THEME_DRAW_COST,
      drawCounts: THEME_DRAW_COUNTS,
      softPity: pity.softPity,
      hardPity: pity.hardPity,
    }])),
    pointsConfig: POINTS_CONFIG,
    dailyCheckIn: getCheckInStatus(rec, Date.now()),
    profile: buildPlayerShopProfile(cleanName, rec),
  };
}

export function getPublicProfileSkin(nickname) {
  const record = store.players[nickname.trim().toLowerCase()];
  return record?.equippedCosmetics?.profile || DEFAULT_EQUIPPED_COSMETICS.profile;
}

export function buyCosmetic(nickname, itemId) {
  const cleanName = String(nickname || '').trim();
  if (!cleanName) return { error: '请先输入玩家昵称' };

  const item = COSMETIC_BY_ID.get(itemId);
  if (!item) return { error: '商品不存在' };
  if (item.limited || item.nsfw || THEME_POOL.includes(item)) return { error: '请在对应的壁纸卡池获取该装扮' };

  const rec = getOrCreatePlayerRecord(cleanName);
  if (rec.unlockedCosmetics.includes(item.id)) {
    return { error: '你已拥有该装扮' };
  }
  if ((rec.points || 0) < item.price) {
    return { error: `积分不足（需要 ${item.price} 积分，当前 ${rec.points || 0} 积分）` };
  }

  const updated = {
    ...rec,
    points: rec.points - item.price,
    unlockedCosmetics: [...rec.unlockedCosmetics, item.id],
    equippedCosmetics: { ...rec.equippedCosmetics, [item.type]: item.id },
  };
  if (!persistShopRecord(updated)) throw new Error('无法保存商城购买记录');

  return {
    ok: true,
    item,
    profile: buildPlayerShopProfile(cleanName, updated),
  };
}

export function drawTheme(nickname, targetId, count = 1, poolId = 'permanent', ageConfirmed = false) {
  const cleanName = typeof nickname === 'string' ? nickname.trim() : '';
  if (!cleanName) return { error: '请先输入玩家昵称' };
  const pool = WALLPAPER_POOLS.get(poolId);
  if (!pool) return { error: '壁纸卡池不存在' };
  if (poolId === 'nsfw' && ageConfirmed !== true) return { error: '请先确认已年满 18 周岁' };
  const { key: poolKey, targets, pity } = pool;
  if (!targets.length) return { error: '此卡池暂无上架壁纸' };
  const target = COSMETIC_BY_ID.get(targetId);
  if (!targets.includes(target)) {
    return { error: '请选择当前卡池中的目标壁纸' };
  }
  if (!THEME_DRAW_COUNTS.includes(count)) return { error: '请选择单抽或十连' };
  const cost = THEME_DRAW_COST * count;
  if (getPointsBalance(cleanName) < cost) return { error: `积分不足，需要 ${cost} 积分` };

  const rec = getOrCreatePlayerRecord(cleanName);
  const poolProfile = buildThemePoolProfile(rec[poolKey], pity);
  const { history, lastHit } = poolProfile;
  let { misses, guaranteed, vouchers } = poolProfile;
  const unlocked = new Set(rec.unlockedCosmetics);
  const otherThemes = THEME_POOL.filter((theme) => theme.id !== targetId);
  const hits = [];
  for (let draw = 1; draw <= count; draw += 1) {
    misses += 1;
    if (randomInt(10000) >= themeDropChance(misses, pity)) continue;

    const item = guaranteed || randomInt(2) === 0
      ? target
      : otherThemes[randomInt(otherThemes.length)];
    const duplicate = unlocked.has(item.id);
    hits.push({ draw, itemId: item.id, duplicate, pity: misses, guaranteed });
    unlocked.add(item.id);
    vouchers += Number(duplicate);
    misses = 0;
    guaranteed = item.id !== targetId;
  }
  const batch = { time: Date.now(), targetId, count, hits, misses, guaranteed };
  const updated = {
    ...rec,
    points: rec.points - cost,
    unlockedCosmetics: [...unlocked],
    [poolKey]: {
      targetId,
      misses,
      guaranteed,
      vouchers,
      lastHit: hits.at(-1) ?? lastHit,
      history: [...history, batch].slice(-THEME_HISTORY_LIMIT),
    },
  };
  if (!persistShopRecord(updated)) throw new Error('无法保存壁纸抽卡结果');
  const firstHit = hits[0];
  return {
    ok: true,
    batch,
    ...(count === 1 && {
      item: firstHit ? COSMETIC_BY_ID.get(firstHit.itemId) : null,
      duplicate: firstHit?.duplicate ?? false,
    }),
    profile: buildPlayerShopProfile(cleanName, updated),
  };
}

export function equipCosmetic(nickname, itemId) {
  const cleanName = String(nickname || '').trim();
  if (!cleanName) return { error: '请先输入玩家昵称' };

  const item = COSMETIC_BY_ID.get(itemId);
  if (!item) return { error: '装扮不存在' };

  const key = cleanName.toLowerCase();
  const existing = store.players[key];
  if (!existing && item.price > 0) {
    return { error: '尚未解锁该装扮' };
  }

  const rec = getOrCreatePlayerRecord(cleanName);
  if (!rec.unlockedCosmetics.includes(item.id)) {
    return { error: '尚未解锁该装扮' };
  }

  const updated = {
    ...rec,
    equippedCosmetics: { ...rec.equippedCosmetics, [item.type]: item.id },
  };
  if (!persistShopRecord(updated)) throw new Error('无法保存装扮状态');

  return {
    ok: true,
    item,
    profile: buildPlayerShopProfile(cleanName, updated),
  };
}
