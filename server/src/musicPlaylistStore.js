import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const dataDir = process.env.STATS_FILE
  ? path.dirname(path.resolve(process.env.STATS_FILE))
  : fileURLToPath(new URL('../data/', import.meta.url));
const playlistDir = path.join(dataDir, 'music-playlists');

function playlistPath(roomId) {
  const key = createHash('sha256').update(roomId).digest('hex');
  return path.join(playlistDir, `${key}.json`);
}

export function loadMusicPlaylist(roomId) {
  try {
    const { queue, mode } = JSON.parse(fs.readFileSync(playlistPath(roomId), 'utf8'));
    return {
      queue: Array.isArray(queue) ? queue : [],
      mode: ['all', 'one', 'shuffle'].includes(mode) ? mode : 'all',
    };
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('读取房间歌单失败', error);
    return { queue: [], mode: 'all' };
  }
}

export function saveMusicPlaylist(roomId, queue, mode) {
  const file = playlistPath(roomId);
  const temporaryFile = `${file}.${randomUUID()}.tmp`;
  try {
    fs.mkdirSync(playlistDir, { recursive: true });
    fs.writeFileSync(temporaryFile, JSON.stringify({ queue, mode }), 'utf8');
    fs.renameSync(temporaryFile, file);
    return true;
  } catch (error) {
    console.error('保存房间歌单失败', error);
    try {
      fs.rmSync(temporaryFile, { force: true });
    } catch (cleanupError) {
      console.error('清理歌单临时文件失败', cleanupError);
    }
    return false;
  }
}
