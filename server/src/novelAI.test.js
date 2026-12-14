import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zipSync } from 'fflate';
import { imageChunkSize } from '../../client/src/data/novelAI.js';

async function save(send, { id, png, square, proof }, orientation) {
  for (let offset = 0; offset < png.length; offset += imageChunkSize) {
    const chunk = png.subarray(offset, offset + imageChunkSize);
    const result = await send('save', { id, square, proof, orientation, size: png.length, chunk, offset });
    if (result.error || result.orientation) return result;
    assert.equal(result.received, offset + chunk.length);
  }
  assert.fail('missing save acknowledgement');
}

test('NovelAI room credentials, billing and private wallpaper slot', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.parse('2026-12-14T04:00:00Z') });
  const advance = ms => t.mock.timers.tick(ms);
  const flush = () => new Promise(resolve => setImmediate(resolve));
  const root = mkdtempSync(join(tmpdir(), 'novelai-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  process.env.STATS_FILE = join(root, 'stats.json');
  process.env.NOVELAI_MASTER_KEY = 'test'.repeat(10);
  const { registerNovelAI } = await import('./novelAI.js');
  const stats = await import('./statsService.js');
  const room = { roomId: 'A' };
  function client(user, socket = new EventEmitter()) {
    socket.connected = true;
    registerNovelAI(socket, () => user, () => {});
    t.after(() => socket.emit('disconnect'));
    return (action, data = {}) => new Promise(resolve => socket.emit('novelai', { action, ...data }, resolve));
  }
  const host = client({ room, nickname: 'GM', role: 'host' });
  const player = client({ room, nickname: 'Alice', role: 'player' });
  const settings = { limit: 2, key: 'private-test-token' };
  assert.ok((await player('configure', settings)).error);
  assert.equal((await host('configure', settings)).configured, true);
  const files = () => readdirSync(join(root, 'novelai'));
  assert.ok(!readFileSync(join(root, 'novelai', files()[0]), 'utf8').includes(settings.key));
  assert.ok(!JSON.stringify(await player('status')).includes(settings.key));
  assert.equal((await client({ room: { roomId: 'B' }, nickname: 'Bob' })('status')).configured, false);
  const params = { prompt: 'sky', negative: '', orientation: 'portrait', model: 'other', nickname: 'Bob' };
  const draw = () => player('generate', params);
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXkAAAAASUVORK5CYII=', 'base64');
  let fail = true;
  const api = t.mock.method(globalThis, 'fetch', async () => fail
    ? new Response(settings.key, { status: 401 })
    : new Response(zipSync({ 'image_0.png': png })));
  assert.match((await draw()).error, /积分/);
  assert.equal(api.mock.callCount(), 0);
  stats.claimDailyCheckIn('Alice');
  for (const invalid of [
    { steps: 0 }, { steps: 29 }, { steps: 1.5 }, { scale: 0 }, { scale: 8.1 },
    { scale: 5.56 }, { seed: -1 }, { seed: 2 ** 32 }, { seed: '2' }, { sampler: 'constructor' },
  ]) {
    assert.ok((await player('generate', { ...params, ...invalid })).error);
  }
  assert.equal(api.mock.callCount(), 0);
  assert.ok(!JSON.stringify(await draw()).includes(settings.key));
  assert.equal((await player('status')).points, 10);
  fail = false;
  const [first, concurrent] = await Promise.all([draw(), draw()]);
  assert.ok(concurrent.error);
  assert.equal(first.points, 9);
  assert.equal(first.used, 1);
  const options = api.mock.calls[1].arguments[1];
  assert.equal(JSON.parse(options.body).model, 'nai-diffusion-4-5-full');
  const defaults = JSON.parse(options.body).parameters;
  assert.equal(defaults.steps, 23);
  assert.equal(defaults.scale, 5);
  assert.equal(defaults.sampler, 'k_euler_ancestral');
  assert.ok(first.seed >= 1 && first.seed < 2 ** 32);
  assert.equal(defaults.seed, first.seed);
  assert.equal(options.headers.Authorization, 'Bearer ' + settings.key);
  assert.deepEqual(first.png, png);
  assert.deepEqual(await player('load'), {});
  assert.ok((await save(host, first, 'off')).error);
  assert.ok((await save(player, { ...first, png: Buffer.from('tampered') }, 'off')).error);
  assert.deepEqual(await player('load'), {});
  await save(player, first, 'portrait');
  assert.deepEqual(await host('load'), {});
  const custom = { steps: 16, scale: 6.7, sampler: 'k_dpmpp_2m', seed: 4294967295 };
  const large = Buffer.concat([png.subarray(0, -12), Buffer.alloc(2 * imageChunkSize), png.subarray(-12)]);
  api.mock.mockImplementationOnce(async () => new Response(large));
  const waiting = player('generate', { ...params, ...custom, n_samples: 4 });
  advance(4999);
  await flush();
  assert.equal(api.mock.callCount(), 2);
  advance(1);
  const second = await waiting;
  const sent = JSON.parse(api.mock.calls[2].arguments[1].body).parameters;
  for (const [name, value] of Object.entries(custom)) assert.equal(sent[name], value);
  assert.equal(sent.n_samples, 1);
  assert.equal(second.seed, custom.seed);
  await save(player, second, 'off');
  assert.ok((await player('load')).png.equals(large));
  const reconnect = client({ room, nickname: 'Alice', role: 'player' });
  assert.equal((await save(reconnect, first, 'off')).orientation, 'off');
  await player('equip', { orientation: 'landscape' });
  assert.deepEqual(await player('load'), { orientation: 'landscape', square: false, png });
  assert.equal(files().filter(f => f.endsWith('.wallpaper')).length, 1);
  assert.match((await draw()).error, /次数/);
  assert.equal(api.mock.callCount(), 3);
  const { date, refreshInMs } = stats.drawingBalance('alice');
  const midnight = Date.parse(date + 'T00:00:00+08:00') + 86400000;
  assert.ok(refreshInMs > 0);
  assert.equal(stats.drawingBalance('alice', midnight - 1).used, 2);
  assert.equal(stats.drawingBalance('alice', midnight).used, 0);
  assert.equal(stats.drawingBalance('alice', midnight).points, 8);
  assert.equal(stats.roomDrawingCount('A', date), 2);
  assert.equal(stats.roomDrawingCount('B', date), 0);
  assert.equal(stats.roomDrawingCount('A', stats.drawingBalance('alice', midnight).date), 0);
  assert.ok((await host('configure', { key: '', limit: 4, roomLimit: -1 })).error);
  assert.equal((await host('configure', { key: '', limit: 4, roomLimit: 2 })).roomUsed, 2);
  assert.match((await draw()).error, /房间/);
  assert.equal(api.mock.callCount(), 3);
  await t.test('square images can replace a wallpaper but cannot be equipped', async () => {
    await host('configure', { key: '', limit: 4, roomLimit: null });
    advance(5000);
    const image = await player('generate', { ...params, orientation: 'square', scale: 8 });
    assert.equal(image.square, true);
    const { width, height, scale } = JSON.parse(api.mock.calls.at(-1).arguments[1].body).parameters;
    assert.deepEqual([width, height, scale], [1024, 1024, 8]);
    assert.ok((await save(player, { ...image, square: false }, 'portrait')).error);
    assert.ok((await save(player, image, 'portrait')).error);
    assert.equal((await player('load')).orientation, 'landscape');
    await save(player, image, 'off');
    const rejoined = client({ room, nickname: 'Alice', role: 'player' });
    for (const orientation of ['portrait', 'landscape']) {
      assert.ok((await rejoined('equip', { orientation, square: false })).error);
    }
    assert.deepEqual(await rejoined('load'), { orientation: 'off', square: true, png });
    advance(5000);
    const wide = await player('generate', { ...params, orientation: 'landscape' });
    await save(player, wide, 'landscape');
    assert.deepEqual(await player('load'), { orientation: 'landscape', square: false, png });
    assert.equal(files().filter(f => f.endsWith('.wallpaper')).length, 1);
  });
  await t.test('FIFO, live positions, disconnect, failure and balance changes', async () => {
    advance(5000);
    function joinQueue(nickname) {
      stats.claimDailyCheckIn(nickname);
      const socket = new EventEmitter();
      const positions = [];
      socket.on('novelai_queue', ({ ahead }) => positions.push(ahead));
      const send = client({ room, nickname, role: 'player' }, socket);
      const generate = () => send('generate', { ...params, prompt: nickname });
      return { positions, generate, result: generate(), disconnect: () => socket.emit('disconnect') };
    }
    const order = [];
    let finishFirst;
    api.mock.mockImplementation(async (_, options) => {
      order.push(JSON.parse(options.body).input);
      if (order.length === 1) return new Promise(resolve => { finishFirst = resolve; });
      return new Response(png);
    });
    const first = joinQueue('first');
    const leaving = joinQueue('leaving');
    const broke = joinQueue('broke');
    const next = joinQueue('next');
    const last = joinQueue('last');
    assert.ok((await next.generate()).error);
    assert.deepEqual(order, ['first']);
    assert.deepEqual(last.positions, [4]);
    leaving.disconnect();
    await flush();
    assert.deepEqual(last.positions, [4, 3]);
    stats.adjustPlayerPoints('broke', -10);
    finishFirst(new Response(null, { status: 400 }));
    assert.ok((await first.result).error);
    assert.match((await broke.result).error, /积分/);
    assert.equal((await next.result).points, 9);
    advance(5000);
    assert.equal((await last.result).points, 9);
    assert.deepEqual(order, ['first', 'next', 'last']);
    assert.deepEqual(next.positions, [3, 2, 1, 0]);
    assert.deepEqual(last.positions, [4, 3, 2, 1, 0, 0]);
    assert.equal(stats.getPointsBalance('first'), 10);
    assert.equal(stats.getPointsBalance('leaving'), 10);
  });
  await t.test('rate limit pauses the room, retries once and enforces shared remaining quota', async () => {
    advance(5000);
    const { roomUsed } = await host('status');
    await host('configure', { key: '', limit: 5, roomLimit: roomUsed + 1 });
    const events = [];
    const socket = new EventEmitter();
    socket.on('novelai_queue', event => events.push(event));
    const send = client({ room, nickname: 'first', role: 'player' }, socket);
    const other = client({ room, nickname: 'next', role: 'player' });
    const start = api.mock.callCount();
    api.mock.mockImplementationOnce(async () => new Response(null, { status: 429, headers: { 'Retry-After': '12' } }));
    const head = send('generate', params);
    const tail = other('generate', params);
    await flush();
    assert.deepEqual(events.at(-1), { ahead: 0, waitMs: 12000, limited: true });
    advance(11999);
    await flush();
    assert.equal(api.mock.callCount(), start + 1);
    advance(1);
    assert.equal((await head).points, 9);
    advance(5000);
    assert.match((await tail).error, /房间/);
    assert.equal(api.mock.callCount(), start + 2);
    assert.equal((await host('status')).roomUsed, roomUsed + 1);
    const stored = JSON.parse(readFileSync(process.env.STATS_FILE, 'utf8'));
    assert.equal(stored.dailyDrawings.rooms.A, roomUsed + 1);
    await host('configure', { key: '', limit: 5, roomLimit: null });
    api.mock.mockImplementation(async () => new Response(null, { status: 429 }));
    const limited = send('generate', params);
    await flush();
    assert.equal(events.at(-1).waitMs, 30000);
    advance(30000);
    assert.match((await limited).error, /限流/);
    assert.equal((await send('status')).points, 9);
    assert.equal((await host('status')).roomUsed, roomUsed + 1);
    const pending = send('generate', params);
    assert.equal(events.at(-1).waitMs, 60000);
    await host('configure', { key: '', limit: 5, roomLimit: 0 });
    advance(60000);
    assert.match((await pending).error, /房间/);
  });
  await host('configure', { key: '', clear: true, limit: 2 });
  assert.equal((await player('status')).configured, false);
});
