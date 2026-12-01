import { io } from 'socket.io-client';

// 在 dev 模式下通过 Vite proxy 连到同源，生产模式下直接连当前 host
export const socket = io({
  autoConnect: true,
  transports: ['websocket', 'polling'],
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 800,
  reconnectionDelayMax: 4000,
  timeout: 15000,
});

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
