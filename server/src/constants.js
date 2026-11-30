// 完整游戏常量数据（硬编码于服务端）

export const GM_PASSWORD = process.env.GM_PASSWORD || 'darkforest';

// 标准星图邻接表（9 个星系，连线距离均为 1）
export const STAR_ADJACENCY = {
  1: [2, 3, 4],
  2: [1, 4, 6],
  3: [1, 4, 7],
  4: [1, 2, 3, 5],
  5: [4, 6, 7, 8],
  6: [2, 5, 8],
  7: [3, 5, 9],
  8: [5, 6, 9],
  9: [7, 8],
};

export const STAR_METADATA = {
  1: { id: 1, name: '1号星系', tag: '边缘', x: 120, y: 280 },
  2: { id: 2, name: '2号星系', tag: '外环', x: 290, y: 120 },
  3: { id: 3, name: '3号星系', tag: '外环', x: 290, y: 440 },
  4: { id: 4, name: '4号星系', tag: '中央星系', x: 380, y: 280 },
  5: { id: 5, name: '5号星系', tag: '中央星系', x: 580, y: 280 },
  6: { id: 6, name: '6号星系', tag: '外环', x: 640, y: 110 },
  7: { id: 7, name: '7号星系', tag: '外环', x: 640, y: 450 },
  8: { id: 8, name: '8号星系', tag: '外环', x: 790, y: 190 },
  9: { id: 9, name: '9号星系', tag: '边缘星系', x: 880, y: 340 },
};

// 完整 72 张手牌模板定义
export const CARD_TEMPLATES = [
  // 1. 广播牌（28张）
  {
    templateId: 'bc_star_coop',
    name: '恒星广播（合作）',
    category: 'broadcast',
    cost: 0,
    range: 1,
    intent: 'coop',
    count: 9,
    description: '背面打出并指定距离1以内1个星系。双合作各+3能量；被伪装则0能量；无人回应+1能量。',
  },
  {
    templateId: 'bc_star_disguise',
    name: '恒星广播（伪装）',
    category: 'broadcast',
    cost: 0,
    range: 1,
    intent: 'disguise',
    count: 5,
    description: '背面打出并指定距离1以内1个星系。背刺合作方独得+5能量；双伪装各0能量；无人回应+1能量。',
  },
  {
    templateId: 'bc_cosmic_coop',
    name: '宇宙广播（合作）',
    category: 'broadcast',
    cost: 1,
    range: 2,
    intent: 'coop',
    count: 6,
    description: '背面打出并指定距离2以内1个星系（合作）。',
  },
  {
    templateId: 'bc_cosmic_disguise',
    name: '宇宙广播（伪装）',
    category: 'broadcast',
    cost: 1,
    range: 2,
    intent: 'disguise',
    count: 4,
    description: '背面打出并指定距离2以内1个星系（伪装）。',
  },
  {
    templateId: 'bc_hyper_coop',
    name: '超距广播（合作）',
    category: 'broadcast',
    cost: 2,
    range: Infinity,
    intent: 'coop',
    count: 2,
    description: '背面打出并指定全图任意1个星系（合作）。',
  },
  {
    templateId: 'bc_hyper_disguise',
    name: '超距广播（伪装）',
    category: 'broadcast',
    cost: 2,
    range: Infinity,
    intent: 'disguise',
    count: 2,
    description: '背面打出并指定全图任意1个星系（伪装）。',
  },

  // 2. 打击牌（17张）
  {
    templateId: 'stk_thermonuclear',
    name: '热核打击',
    category: 'strike',
    cost: 4,
    level: 1,
    strikeType: 'thermonuclear',
    count: 4,
    description: '1级打击：若目标未防御则淘汰；若被防御，则随机摧毁目标星系上 1 个建设。',
  },
  {
    templateId: 'stk_photoid',
    name: '光粒打击',
    category: 'strike',
    cost: 6,
    level: 2,
    strikeType: 'photoid',
    count: 4,
    description: '2级打击：无论是否防御，均毁灭目标恒星（可被掩体星环/量子幽灵防御）。',
  },
  {
    templateId: 'stk_annihilation',
    name: '湮灭打击',
    category: 'strike',
    cost: 8,
    level: 3,
    strikeType: 'annihilation',
    count: 3,
    description: '3级打击：无论是否防御，均毁灭目标恒星及所有建造牌（仅量子幽灵可防御）。',
  },
  {
    templateId: 'stk_dimensional',
    name: '降维打击',
    category: 'strike',
    cost: 10,
    level: Infinity,
    strikeType: 'dimensional',
    count: 3,
    description: '∞级打击：彻底清除目标星系，无法防御。',
  },
  {
    templateId: 'stk_tech_lock',
    name: '科技锁死',
    category: 'strike',
    cost: 4,
    level: Infinity,
    strikeType: 'tech_lock',
    count: 3,
    description: '∞级打击：立即生效，目标星系玩家弃掉手中与面前所有建造牌，不影响生存。',
  },

  // 3. 建设牌（27张）
  {
    templateId: 'bld_solar',
    name: '太阳能阵列',
    category: 'building',
    cost: 2,
    energyPerTurn: 1,
    dependsOnStar: true,
    count: 5,
    description: '回合开始能量+1（依赖恒星，恒星毁灭后失效）。',
  },
  {
    templateId: 'bld_fusion',
    name: '聚变反应堆',
    category: 'building',
    cost: 3,
    energyPerTurn: 1,
    dependsOnStar: false,
    count: 4,
    description: '回合开始能量+1（不依赖恒星）。',
  },
  {
    templateId: 'bld_antimatter',
    name: '反物质引擎',
    category: 'building',
    cost: 6,
    energyPerTurn: 2,
    dependsOnStar: false,
    count: 3,
    description: '回合开始能量+2（不依赖恒星）。',
  },
  {
    templateId: 'bld_dyson',
    name: '戴森球',
    category: 'building',
    cost: 6,
    energyPerTurn: 3,
    dependsOnStar: true,
    maxPerStar: 1,
    count: 3,
    description: '回合开始能量+3（依赖恒星，每个星系限建1个）。',
  },
  {
    templateId: 'bld_bunker',
    name: '掩体星环',
    category: 'building',
    cost: 6,
    survivalLevel: 2,
    count: 5,
    description: '可在等级2及以下打击（热核打击、光粒打击）中幸存。',
  },
  {
    templateId: 'bld_quantum',
    name: '量子幽灵',
    category: 'building',
    cost: 8,
    survivalLevel: 3,
    count: 3,
    description: '可在等级3及以下打击（含湮灭打击）中幸存。',
  },
  {
    templateId: 'bld_lightspeed',
    name: '光速飞船',
    category: 'building',
    cost: 10,
    oneTimeJump: true,
    count: 2,
    description: '跃迁至随机其他未清除星系，不带能量和建造牌，限1次。',
  },
  {
    templateId: 'bld_listener',
    name: '监听基地',
    category: 'building',
    cost: 2,
    noMandatoryBroadcast: true,
    count: 2,
    description: '所在星系被广播直接指定时，可免除强制回应，自由选择不回应（保持静默）。',
  },
];

export function createFullDeck() {
  const deck = [];
  let uid = 1;
  for (const tpl of CARD_TEMPLATES) {
    for (let i = 0; i < tpl.count; i++) {
      deck.push({
        id: `card_${uid++}_${tpl.templateId}`,
        ...tpl,
        // Normalize Infinity for JSON serialization (null or 999)
        rangeValue: tpl.range === Infinity ? 999 : tpl.range,
        levelValue: tpl.level === Infinity ? 999 : tpl.level,
      });
    }
  }
  return deck;
}

export function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
