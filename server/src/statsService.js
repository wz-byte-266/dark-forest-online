import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const STATS_FILE = process.env.STATS_FILE
  ? path.resolve(process.env.STATS_FILE)
  : path.resolve(__dirname, '../data/stats.json');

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

function saveStore() {
  try {
    const dir = path.dirname(STATS_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const tmpFile = `${STATS_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(store, null, 2), 'utf-8');
    fs.renameSync(tmpFile, STATS_FILE);
  } catch (err) {
    console.error('⚠️ 保存持久化战绩文件失败:', err.message);
  }
}

function getOrCreatePlayerRecord(nickname) {
  const cleanName = String(nickname || '').trim();
  const key = cleanName.toLowerCase();
  if (!store.players[key]) {
    store.players[key] = {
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
      achievements: [],
      lastPlayedAt: null,
    };
  }
  const rec = store.players[key];
  rec.nickname = cleanName; // 保持最新显示昵称
  if (!Array.isArray(rec.achievements)) rec.achievements = [];
  return rec;
}

/**
 * 在对局结束时记录统计数据与成就解锁
 * @param {object} room
 * @param {'solo'|'deterrence'|'peace'|'eternal_darkness'|'manual'} endingType
 * @returns {Array<{ nickname: string, unlocked: Array<{ id, name, icon, rarity, description }> }>}
 */
export function recordMatchResult(room, endingType) {
  const meta = ENDING_META[endingType] || ENDING_META.manual;
  const now = Date.now();

  store.totalGames += 1;
  store.endings[meta.key] = (store.endings[meta.key] || 0) + 1;

  const winnerIds = new Set((room.winnerInfo?.winners || []).map((w) => w.id));
  const unlockedByPlayer = [];

  if (meta.natural) {
    store.naturalGames += 1;
    for (const p of room.players || []) {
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
  return unlockedByPlayer;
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
