import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const dataDir = process.env.STATS_FILE
  ? path.dirname(path.resolve(process.env.STATS_FILE))
  : fileURLToPath(new URL('../data/', import.meta.url));
const wordDir = path.join(dataDir, 'party-words');

function wordFile(roomId) {
  const key = createHash('sha256').update(roomId).digest('hex');
  return path.join(wordDir, `${key}.json`);
}

function normalizeGroups(value) {
  if (!Array.isArray(value)) return [];
  const words = value.filter((word) => typeof word === 'string' && word.length);
  if (words.length) return [{ name: '自定义', words }];
  return value.filter((group) => group && typeof group.name === 'string' && Array.isArray(group.words));
}

export function loadPartyWords(roomId) {
  try {
    const data = JSON.parse(fs.readFileSync(wordFile(roomId), 'utf8'));
    return {
      draw: normalizeGroups(data?.draw),
      say: normalizeGroups(data?.say),
    };
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('读取猜词题库失败', error);
    return { draw: [], say: [] };
  }
}

export function savePartyWords(roomId, words) {
  const file = wordFile(roomId);
  const temporary = `${file}.${randomUUID()}.tmp`;
  try {
    fs.mkdirSync(wordDir, { recursive: true });
    fs.writeFileSync(temporary, JSON.stringify(words), 'utf8');
    fs.renameSync(temporary, file);
    return true;
  } catch (error) {
    console.error('保存猜词题库失败', error);
    try {
      fs.rmSync(temporary, { force: true });
    } catch (cleanupError) {
      console.error('清理题库临时文件失败', cleanupError);
    }
    return false;
  }
}
