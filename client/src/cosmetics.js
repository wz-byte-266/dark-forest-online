const STORAGE_KEY = 'dark_forest_cosmetics';
const QIAN_PORTRAIT_KEY = 'dark_forest_qian_portrait';

export function loadQianPortrait() {
  try {
    return localStorage.getItem(QIAN_PORTRAIT_KEY) === '2' ? 2 : 1;
  } catch {
    return 1;
  }
}

export function saveQianPortrait(portrait) {
  try {
    localStorage.setItem(QIAN_PORTRAIT_KEY, String(portrait));
  } catch {
    // 当前页面仍可切换背景。
  }
}

const DEFAULT_COSMETICS = {
  theme: 'theme_default',
  card: 'card_default',
  profile: 'profile_default',
};

export function normalizeCosmetics(value) {
  return Object.fromEntries(Object.entries(DEFAULT_COSMETICS).map(([slot, fallback]) => [
    slot,
    typeof value?.[slot] === 'string' && value[slot] ? value[slot] : fallback,
  ]));
}

export function getProfileSkinClass(profileSkin) {
  const skin = /^profile_([a-z]+)$/.exec(profileSkin)?.[1];
  return skin && skin !== 'default' ? `df-profile-${skin}` : '';
}

export function loadCosmetics() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return {
      nickname: typeof saved?.nickname === 'string' ? saved.nickname : '',
      equippedCosmetics: normalizeCosmetics(saved?.equippedCosmetics ?? saved),
    };
  } catch {
    return { nickname: '', equippedCosmetics: normalizeCosmetics() };
  }
}

export function saveCosmetics(profile) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // 当前页面仍可使用装扮。
  }
}
