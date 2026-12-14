import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash, createHmac, timingSafeEqual, createCipheriv, createDecipheriv, randomBytes, randomUUID, randomInt } from 'node:crypto';
import { unzipSync } from 'fflate';
import { STATS_FILE, drawingBalance, payForDrawing, roomDrawingCount } from './statsService.js';
import { defaults, formats, imageChunkSize, maxSeed, validateSettings } from '../../client/src/data/novelAI.js';

const dir = path.join(path.dirname(STATS_FILE), 'novelai');
const digest = value => createHash('sha256').update(value).digest('hex');
const pendingAccounts = new Set();
const queues = new WeakMap();
// Preserve the original file markers 0–2. Square images are always unequipped.
const directions = ['off', 'portrait', 'landscape'];
const squareMarker = 3;
const maxBytes = 8 * 1024 * 1024;

const cooldownMs = 5000;

function retryDelay(header, attempt) {
  const delay = /^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now();
  return Number.isFinite(delay) ? Math.max(cooldownMs, delay) : 30000 * (attempt + 1);
}

// Keep the head in place during a rate-limit pause, including its automatic retry.
function enqueue(room, socket, account) {
  const queue = queues.get(room) ?? { entries: [], until: 0 };
  queues.set(room, queue);
  pendingAccounts.add(account);
  const { entries } = queue;
  const entry = { socket };
  entries.push(entry);

  function update(start = 0) {
    const waitMs = Math.max(0, queue.until - Date.now());
    for (let i = start; i < entries.length; i++) {
      entries[i].socket.emit('novelai_queue', { ahead: i, waitMs, limited: waitMs > 0 && queue.limited });
    }
    if (entries.length && waitMs && !queue.timer) {
      queue.timer = setTimeout(() => {
        queue.timer = null;
        update();
      }, Math.min(waitMs, 2147483647));
    } else if (!waitMs) {
      entries[0]?.start?.();
    }
  }
  return {
    wait() {
      return new Promise(resolve => {
        if (!socket.connected) return resolve(false);
        const cancel = () => resolve(false);
        entry.start = () => {
          socket.off('disconnect', cancel);
          entry.start = null;
          resolve(true);
        };
        socket.once('disconnect', cancel);
        update(entries.indexOf(entry));
      });
    },
    pause(ms, limited) {
      queue.until = Date.now() + ms;
      queue.limited = limited;
    },
    release() {
      const index = entries.indexOf(entry);
      entries.splice(index, 1);
      pendingAccounts.delete(account);
      if (!entries.length) {
        clearTimeout(queue.timer);
        queue.timer = null;
      } else update(index);
    },
  };
}

function eligibility({ points, used, limit, configured, roomLimit, roomUsed }) {
  if (!configured) return '请主持人配置密钥';
  if (roomLimit != null && roomUsed >= roomLimit) return '本房间今日生图次数已用完';
  if (used >= limit) return '今日次数已用完';
  if (points < 1) return '积分不足';
}

function masterKey() {
  const secret = process.env.NOVELAI_MASTER_KEY;
  if (secret) {
    if (secret.length < 32) throw new Error('Invalid master key');
    return createHash('sha256').update(secret).digest();
  }
  const file = path.join(os.homedir(), '.dark-forest-novelai.key');
  if (!fs.existsSync(file)) fs.writeFileSync(file, randomBytes(32), { flag: 'wx', mode: 0o600 });
  return fs.readFileSync(file);
}

// Authenticate browser-held originals without retaining a server-side history.
function imageProof(account, id, square, png) {
  const signingKey = createHmac('sha256', masterKey()).update('novelai-image-v1').digest();
  return createHmac('sha256', signingKey).update(JSON.stringify([account, id, square])).update(png).digest();
}

function seal(key, room) {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', masterKey(), iv);
  cipher.setAAD(Buffer.from(room));
  return Buffer.concat([iv, cipher.update(key), cipher.final(), cipher.getAuthTag()]).toString('base64');
}

function unseal(value, room) {
  const bytes = Buffer.from(value, 'base64');
  const cipher = createDecipheriv('aes-256-gcm', masterKey(), bytes.subarray(0, 12));
  cipher.setAAD(Buffer.from(room));
  cipher.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([cipher.update(bytes.subarray(12, -16)), cipher.final()]).toString();
}

function write(file, data) {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(file + '.tmp', data, { mode: 0o600 });
  fs.renameSync(file + '.tmp', file);
}

async function generate(key, prompt, negative, orientation, settings) {
  const [width, height] = formats[orientation];
  const caption = base_caption => ({ base_caption, char_captions: [] });
  const response = await fetch('https://image.novelai.net/ai/generate-image', {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(100000),
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      action: 'generate', input: prompt, model: 'nai-diffusion-4-5-full',
      parameters: {
        params_version: 3, width, height, n_samples: 1, noise_schedule: 'karras',
        ...settings,
        negative_prompt: negative, use_coords: false, characterPrompts: [],
        v4_prompt: { caption: caption(prompt), use_coords: false, use_order: true },
        v4_negative_prompt: { caption: caption(negative), legacy_uc: false },
      },
    }),
  });
  if (!response.ok) {
    await response.body?.cancel();
    if (response.status === 429) return { limited: true, retryAfter: response.headers.get('retry-after') };
    return { error: ({
      401: '密钥无效，请联系主持人', 402: 'NovelAI 额度不足', 403: 'NovelAI 拒绝访问',
      400: '请检查提示词或缩短内容',
    })[response.status] || 'NovelAI 暂时无法生成，请稍后重试' };
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > maxBytes) throw new Error();
    chunks.push(chunk);
  }
  let png = Buffer.concat(chunks);
  if (png.toString('ascii', 0, 2) === 'PK') {
    let selected = false;
    const files = unzipSync(png, { filter: entry => {
      if (selected || !/\.png$/i.test(entry.name) || entry.originalSize > maxBytes) return false;
      selected = true;
      return true;
    } });
    png = Buffer.from(Object.values(files)[0]);
  }
  if (png.toString('hex', 0, 8) !== '89504e470d0a1a0a' ||
      png.toString('ascii', -8 + png.length, png.length - 4) !== 'IEND') throw new Error();
  return { png };
}

// Only acknowledge the requesting socket. Never add images or credentials to room state.
export function registerNovelAI(socket, identify, publish) {
  let upload;
  let uploadTimer;
  function clearUpload() {
    clearTimeout(uploadTimer);
    upload = null;
  }
  socket.on('disconnect', clearUpload);
  socket.on('novelai', async (data, ack) => {
    if (typeof ack !== 'function') return;
    try {
      const user = identify();
      if (!user || !data) return ack({ error: '请先加入房间' });
      const { room, nickname, role } = user;
      const account = digest(nickname.trim().toLowerCase());
      const configFile = path.join(dir, 'room-' + digest(room.roomId) + '.json');
      const imageFile = path.join(dir, account + '.wallpaper');
      const readConfig = () => fs.existsSync(configFile)
        ? JSON.parse(fs.readFileSync(configFile, 'utf8')) : { limit: 5 };
      let config = readConfig();
      const status = () => {
        const balance = drawingBalance(nickname);
        return { configured: !!config.token, limit: config.limit, ...balance,
          roomLimit: config.roomLimit ?? null, roomUsed: roomDrawingCount(room.roomId, balance.date) };
      };
      const { action, orientation } = data;
      if (action === 'status') return ack(status());
      if (action === 'configure') {
        if (role !== 'host') return ack({ error: '仅主持人可配置' });
        const { key, limit, clear, roomLimit = config.roomLimit ?? null } = data;
        if (!Number.isSafeInteger(limit) || limit < 0 || limit > 9999 ||
            (roomLimit !== null && (!Number.isSafeInteger(roomLimit) || roomLimit < 0 || roomLimit > 999999)) ||
            typeof key !== 'string' || !/^[!-~]{0,2048}$/.test(key)) return ack({ error: '请检查密钥和每日上限' });
        config.limit = limit;
        config.roomLimit = roomLimit;
        if (clear) delete config.token;
        else if (key) config.token = seal(key, room.roomId);
        write(configFile, JSON.stringify(config));
        return ack(status());
      }
      if (action === 'load') {
        if (!fs.existsSync(imageFile)) return ack({});
        const saved = fs.readFileSync(imageFile);
        const square = saved[0] === squareMarker;
        return ack({ square, orientation: square ? 'off' : directions[saved[0]], png: saved.subarray(1) });
      }
      if (action === 'save' || action === 'equip') {
        const index = directions.indexOf(orientation);
        if (index < 0) return ack({ error: '请选择壁纸方向' });
        let png;
        let square;
        if (action === 'save') {
          const { id, proof, chunk, offset, size } = data;
          if (typeof id !== 'string' || id.length !== 36 || typeof data.square !== 'boolean' ||
              typeof proof !== 'string' || !/^[a-f0-9]{64}$/.test(proof) ||
              !Number.isInteger(size) || size < 1 || size > maxBytes ||
              !Number.isInteger(offset) || offset < 0 || offset >= size ||
              !Buffer.isBuffer(chunk) || chunk.length !== Math.min(imageChunkSize, size - offset)) {
            return ack({ error: '图片数据无效，请重新保存' });
          }
          if (offset === 0) upload = { account, id, size, chunks: [], received: 0 };
          if (upload?.account !== account || upload.id !== id || upload.size !== size || upload.received !== offset) {
            return ack({ error: '图片传输中断，请重新保存' });
          }
          upload.chunks.push(chunk);
          upload.received += chunk.length;
          if (upload.received < size) {
            clearTimeout(uploadTimer);
            uploadTimer = setTimeout(clearUpload, 30000).unref();
            return ack({ received: upload.received });
          }
          png = Buffer.concat(upload.chunks, size);
          clearUpload();
          square = data.square;
          if (!timingSafeEqual(imageProof(account, id, square, png), Buffer.from(proof, 'hex'))) {
            return ack({ error: '图片校验失败，请使用本人生成的原图' });
          }
        } else {
          if (!fs.existsSync(imageFile)) return ack({ error: '尚未保存图片' });
          const saved = fs.readFileSync(imageFile);
          png = saved.subarray(1);
          square = saved[0] === squareMarker;
        }
        if (square && orientation !== 'off') return ack({ error: '方形图片不能设为壁纸' });
        write(imageFile, Buffer.concat([Buffer.from([square ? squareMarker : index]), png]));
        return ack({ orientation, square });
      }
      if (action !== 'generate' || !Object.hasOwn(formats, orientation) ||
          typeof data.prompt !== 'string' || !data.prompt.trim() || data.prompt.length > 2000 ||
          typeof data.negative !== 'string' || data.negative.length > 2000) return ack({ error: '请检查提示词或尺寸' });
      const { steps = defaults.steps, scale = defaults.scale, sampler = defaults.sampler,
        seed = randomInt(1, maxSeed + 1) } = data;
      const settings = { steps, scale, sampler, seed };
      const invalid = validateSettings(settings);
      if (invalid) return ack({ error: invalid });
      const denied = eligibility(status());
      if (denied) return ack({ error: denied });
      if (pendingAccounts.has(account)) return ack({ error: '你已有生图请求在处理中' });
      const ticket = enqueue(room, socket, account);
      try {
        const stillJoined = () => {
          const current = identify();
          return socket.connected && current?.room === room && current.nickname === nickname;
        };
        let result;
        for (let attempt = 0; attempt < 2; attempt++) {
          if (!await ticket.wait()) return;
          if (!stillJoined()) return ack({ error: '身份已变更，生图已取消' });
          config = readConfig();
          const blocked = eligibility(status());
          if (blocked) return ack({ error: blocked });
          const key = unseal(config.token, room.roomId);
          result = await generate(key, data.prompt.trim(), data.negative.trim(), orientation, settings);
          if (!result.limited) break;
          ticket.pause(retryDelay(result.retryAfter, attempt), true);
        }
        if (result.limited) return ack({ error: 'NovelAI 仍在限流，队列已暂停，本次未扣积分' });
        if (result.error) return ack(result);
        ticket.pause(cooldownMs, false);
        if (!stillJoined()) return ack({ error: '身份已变更，生图已取消' });
        const id = randomUUID();
        const square = orientation === 'square';
        const proof = imageProof(account, id, square, result.png).toString('hex');
        const error = payForDrawing(nickname, {
          limit: config.limit, roomId: room.roomId, roomLimit: config.roomLimit,
        });
        if (error) return ack({ error });
        ack({ ...status(), id, png: result.png, seed, square, proof });
        publish(room);
      } finally {
        ticket.release();
      }
    } catch {
      ack({ error: '操作失败，请检查网络、服务端密钥和存储配置' });
    }
  });
}
