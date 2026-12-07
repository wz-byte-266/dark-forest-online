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

// 完整手牌模板定义（共 116 张）
export const CARD_TEMPLATES = [
  // 1. 广播牌（30张）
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
    description: '背面打出并指定距离1以内1个星系。背刺合作方独得+6能量；双伪装各0能量；无人回应+1能量；面前伪装达3张公布模糊坐标。',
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
  {
    templateId: 'bc_no_answer',
    name: '不要回答！',
    category: 'broadcast',
    cost: 2,
    range: Infinity,
    intent: 'no_answer',
    count: 2,
    description: '仅可主动打出（不能用于回应广播），背面指定全图任意1个星系。若无人回应：其他所有玩家+1能量，自己-1能量（无能量则随机弃1张手牌，打出后0能量0手牌时不可打出）；若有人回应：结算时公布该回应者的模糊坐标（中央/外环/边缘）。',
  },

  // 2. 打击牌（25张）
  {
    templateId: 'stk_thermonuclear',
    name: '热核打击',
    category: 'strike',
    cost: 4,
    level: 1,
    strikeType: 'thermonuclear',
    count: 6,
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
    cost: 6,
    level: Infinity,
    strikeType: 'tech_lock',
    count: 3,
    description: '∞级打击：立即生效，指定一名其他存活玩家，该玩家接下来3个回合已打出的所有建设造物失效（含产能与防御牌，面壁者计划除外），且无法打出手中建设牌。',
  },
  {
    templateId: 'stk_droplet',
    name: '水滴突袭',
    category: 'strike',
    cost: 2,
    level: 2,
    speed: 2,
    strikeType: 'droplet',
    count: 3,
    description: '2级打击（速度2）：按优先级摧毁目标星系1张已打出的建设牌（防御类优先）；若无已打出建设，则随机摧毁手中1张建造牌；均无则失效，不能直接淘汰玩家。',
  },
  {
    templateId: 'stk_tachyon',
    name: '快子突袭',
    category: 'strike',
    cost: 3,
    level: 1,
    speed: 2,
    strikeType: 'tachyon',
    count: 3,
    description: '1级打击（速度2）：若目标未防御则淘汰；若被防御则无效（不摧毁建筑）。',
  },

  // 3. 建设牌（39张）
  {
    templateId: 'bld_solar',
    name: '太阳能阵列',
    category: 'building',
    cost: 2,
    energyPerTurn: 1,
    dependsOnStar: true,
    count: 6,
    description: '回合开始能量+1（依赖恒星，恒星毁灭后失效）。',
  },
  {
    templateId: 'bld_fusion',
    name: '聚变反应堆',
    category: 'building',
    cost: 3,
    energyPerTurn: 1,
    dependsOnStar: false,
    count: 6,
    description: '回合开始能量+1（不依赖恒星）。',
  },
  {
    templateId: 'bld_dark_matter',
    name: '暗物质收集器',
    category: 'building',
    cost: 4,
    energyPerTurn: 1,
    destroyedStarEnergyPerTurn: 2,
    dependsOnStar: false,
    count: 3,
    description: '回合开始能量+1（不依赖恒星）；若所在星系恒星已被毁灭，改为每回合+2能量。',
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
  {
    templateId: 'bld_swordholder',
    name: '执剑人',
    category: 'building',
    cost: 5,
    dependsOnStar: false,
    swordholder: true,
    count: 2,
    description: '受到非降维打击结算时触发（仅1次，触发后自动废弃，即使被淘汰也生效）：向全宇宙公开攻击者的真实星系坐标；若同时被多名玩家攻击，选择其中一位公布。',
  },
  {
    templateId: 'bld_wallfacer',
    name: '面壁者计划',
    category: 'building',
    cost: 4,
    dependsOnStar: false,
    wallfacer: true,
    count: 2,
    description: '永久使自己受到的科技锁死回合数-1（可叠加）；此外，可将自己打出的下1张建设牌背面朝上（暗置），直到该建设造物被毁灭。',
  },
  {
    templateId: 'bld_black_domain',
    name: '低光速黑洞',
    category: 'building',
    cost: 7,
    dependsOnStar: false,
    blackDomain: true,
    count: 2,
    description: '免疫所有打击牌。从使用后的下一回合开始，无法打打击/广播牌、无法回应广播、仅可通过单方解盟获得能量，且每回合初需额外支付1能量维持（耗尽则死亡）。可主动拆除（当回合不可其他行动，下回合初解除）。',
  },

  // 4. 策略牌（6张）
  {
    templateId: 'str_civilization_years',
    name: '给岁月以文明',
    category: 'strategy',
    cost: 1,
    count: 2,
    description: '指定任意1个恒星已毁灭（未被降维清除）的星系使其恒星复苏；但复苏后的星系内每位玩家最多只能拥有2个造物（已有≥2个时保留现状但无法新建）。',
  },
  {
    templateId: 'str_years_civilization',
    name: '给文明以岁月',
    category: 'strategy',
    cost: 1,
    count: 2,
    description: '复活一个已淘汰的指定玩家，复活在随机无玩家且未毁灭星体（若无则失败）。复活玩家获得4能量和5张牌，位次移至本轮最后，当轮参与出牌。',
  },
  {
    templateId: 'str_eternal_alliance',
    name: '永结同盟',
    category: 'strategy',
    cost: 2,
    count: 2,
    description: '随机向一位存活且没有盟友的其他玩家发出结盟申请。对方同意结盟也需支付2能量（能量不足则失败）；若对方拒绝，退回卡牌和能量。',
  },

  // 5. 特殊基础牌（16张）
  {
    templateId: 'bas_energy_1',
    name: '能量采集',
    category: 'basic',
    cost: 0,
    gainEnergy: 1,
    count: 5,
    description: '基础补给：立即获得 +1 能量（低光速黑洞生效期间不可打出）。',
  },
  {
    templateId: 'bas_energy_2',
    name: '聚变爆发',
    category: 'basic',
    cost: 0,
    gainEnergy: 2,
    count: 3,
    description: '基础补给：立即获得 +2 能量（低光速黑洞生效期间不可打出）。',
  },
  {
    templateId: 'bas_draw_1',
    name: '应急补给',
    category: 'basic',
    cost: 0,
    drawCount: 1,
    count: 4,
    description: '基础调度：立即从牌库抽取 1 张手牌。',
  },
  {
    templateId: 'bas_draw_2',
    name: '技术迭代',
    category: 'basic',
    cost: 0,
    drawCount: 2,
    count: 2,
    description: '基础调度：立即从牌库抽取 2 张手牌。',
  },
  {
    templateId: 'bas_energy_draw',
    name: '能量回收',
    category: 'basic',
    cost: 0,
    gainEnergy: 1,
    drawCount: 1,
    count: 2,
    description: '基础补给：立即获得 +1 能量并从牌库抽取 1 张手牌（低光速黑洞生效期间不可打出）。',
  },
];

// 突发事件列表（第 3 轮起每 2 轮触发一次，持续 1 整轮）
export const COSMIC_EVENTS = [
  {
    id: 'double_production',
    name: '恒星耀斑',
    description: '本轮所有有效产能建筑的能量产出翻倍（低光速黑洞中无法获取能量）。',
  },
  {
    id: 'cost_plus_one',
    name: '真空涨落',
    description: '本轮所有手牌的打出消耗 +1 能量。',
  },
  {
    id: 'energy_gift',
    name: '宇宙射线馈赠',
    description: '所有存活玩家（非黑洞状态）立即额外获得 +1 能量。',
  },
  {
    id: 'extra_draw',
    name: '奇点灵感',
    description: '所有存活玩家立即额外抽取 1 张手牌。',
  },
  {
    id: 'strike_delay',
    name: '超空间乱流',
    description: '所有当前在途打击的剩余飞行轮次 +1。',
  },
  {
    id: 'building_discount',
    name: '技术奇点',
    description: '本轮所有建设牌的打出消耗 -1 能量（最低为 0）。',
  },
];

export function createFullDeck({ excludeRevivalCards = false } = {}) {
  const deck = [];
  let uid = 1;
  for (const tpl of CARD_TEMPLATES) {
    if (excludeRevivalCards && (
      tpl.templateId === 'str_civilization_years' || tpl.templateId === 'str_years_civilization'
    )) continue;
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
