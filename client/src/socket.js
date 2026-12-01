import { io } from 'socket.io-client';

// 在 dev 模式下通过 Vite proxy 连到同源，生产模式下直接连当前 host
// 优先 polling 再升级 websocket，避免部分反向代理/弱网直连 ws 失败导致反复超时重连
export const socket = io({
  autoConnect: true,
  transports: ['polling', 'websocket'],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 800,
  reconnectionDelayMax: 4000,
  timeout: 20000,
});

const CREDS_STORAGE_KEY = 'dark_forest_joined_creds';

export function saveJoinedCreds(creds) {
  try {
    if (creds) {
      sessionStorage.setItem(CREDS_STORAGE_KEY, JSON.stringify(creds));
    }
  } catch {
    // ignore storage errors
  }
}

export function loadJoinedCreds() {
  try {
    const raw = sessionStorage.getItem(CREDS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearJoinedCreds() {
  try {
    sessionStorage.removeItem(CREDS_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function getSessionId(roomId = 'default', nickname = '', role = 'player') {
  const scope = `${roomId}_${role}_${nickname.toLowerCase()}`;
  const key = `dark_forest_session_${scope}`;
  let id = localStorage.getItem(key);
  if (!id) {
    id = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(key, id);
  }
  return id;
}

export function migrateSessionId(roomId = 'default', oldNickname = '', newNickname = '', role = 'player') {
  const oldKey = `dark_forest_session_${roomId}_${role}_${oldNickname.toLowerCase()}`;
  const newKey = `dark_forest_session_${roomId}_${role}_${newNickname.toLowerCase()}`;
  const existing = localStorage.getItem(oldKey);
  if (existing) {
    localStorage.setItem(newKey, existing);
  }
}
