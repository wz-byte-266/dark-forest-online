import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NSFW_WALLPAPERS, nsfwWallpaperFilename } from '../../client/src/data/nsfwWallpapers.js';

const dataDir = process.env.STATS_FILE
  ? path.dirname(path.resolve(process.env.STATS_FILE))
  : fileURLToPath(new URL('../data/', import.meta.url));
export const nsfwWallpaperCacheDir = path.join(dataDir, 'nsfw-wallpapers');

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const DOWNLOAD_TIMEOUT_MS = 120000;
const wallpapers = NSFW_WALLPAPERS.flatMap((wallpaper) =>
  ['landscape', 'portrait'].map((orientation) => ({
    url: wallpaper[orientation],
    filename: nsfwWallpaperFilename(wallpaper, orientation),
  })));

async function downloadWallpaper({ url, filename }) {
  const destination = path.join(nsfwWallpaperCacheDir, filename);
  if (existsSync(destination)) return;

  const signal = AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS);
  const response = await fetch(url, { signal }).catch((error) => {
    if (signal.aborted) {
      throw new Error(`等待 ${new URL(url).hostname} 响应超时（120 秒）`, { cause: error });
    }
    throw error;
  });
  if (!response.ok || !response.headers.get('content-type')?.startsWith('image/png')) {
    await response.body?.cancel();
    throw new Error(`图片源返回 ${response.status} ${response.headers.get('content-type') ?? ''}`);
  }
  const png = Buffer.from(await response.arrayBuffer().catch((error) => {
    if (signal.aborted) {
      throw new Error(`已收到 ${new URL(url).hostname} 响应，但整张图未在 120 秒内下载完成`, { cause: error });
    }
    throw error;
  }));
  if (!png.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)) {
    throw new Error('图片源返回的内容不是 PNG');
  }

  const temporary = `${destination}.${randomUUID()}.tmp`;
  try {
    await writeFile(temporary, png, { flag: 'wx' });
    await rename(temporary, destination);
  } finally {
    await rm(temporary, { force: true });
  }
}

export async function populateNsfwWallpaperCache() {
  await mkdir(nsfwWallpaperCacheDir, { recursive: true });
  const pending = wallpapers.filter(({ filename }) => !existsSync(path.join(nsfwWallpaperCacheDir, filename)));
  const failed = [];
  // 小批量下载，避免启动时同时请求图床上的所有原图。
  for (let offset = 0; offset < pending.length; offset += 4) {
    await Promise.all(pending.slice(offset, offset + 4).map(async (wallpaper) => {
      try {
        await downloadWallpaper(wallpaper);
      } catch (error) {
        failed.push(wallpaper.filename);
        console.warn(`壁纸缓存失败 ${wallpaper.filename}: ${error.message}`);
      }
    }));
  }
  if (pending.length) {
    console.log(`NSFW 壁纸缓存：${wallpapers.length - failed.length}/${wallpapers.length} 张已就绪`);
  }
  return failed.length === 0;
}
