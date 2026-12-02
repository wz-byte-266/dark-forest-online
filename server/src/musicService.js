export const MUSIC_APIS = [
  'https://meting.imlam.com/api',
  'https://api.qijieya.cn/meting/',
  'https://api.i-meto.com/meting/api',
  'https://api.injahow.cn/meting/',
  'https://api.amarea.cn/meting/',
  'https://api.moeyao.cn/meting/',
];

export function extractNeteaseId(raw) {
  const s = String(raw || '').trim();
  if (!s) return null;
  if (/^\d{3,}$/.test(s)) return s;
  const metingMatch = s.match(/^meting:netease:(\d+)$/i);
  if (metingMatch) return metingMatch[1];
  const m =
    s.match(/music\.163\.com\/.*?(?:[?&#]id=|\/song\/)(\d+)/i) ||
    s.match(/y\.music\.163\.com\/m\/song\?.*?id=(\d+)/i);
  return m ? m[1] : null;
}

export async function resolveShortUrlIfNeeded(raw) {
  const s = String(raw || '').trim();
  const shortMatch = s.match(/https?:\/\/163cn\.tv\/[^\s)）]+/i);
  if (!shortMatch) return s;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const resp = await fetch(shortMatch[0], {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
    });
    return resp.url || s;
  } catch {
    return s;
  } finally {
    clearTimeout(timer);
  }
}

function metingUrl(type, id, api, opts = {}) {
  const u = new URL(api);
  const params = { server: 'netease', type, id: String(id) };
  if (type === 'search') {
    params.page = String(opts.page || 1);
    params.limit = String(opts.limit || 10);
  }
  if (type === 'url') {
    params.redirect = '1';
  }
  u.search = new URLSearchParams(params).toString();
  return u.href;
}

function metingSongId(item) {
  const direct =
    item?.id ??
    item?.songmid ??
    item?.songMid ??
    item?.mid ??
    item?.songid ??
    item?.songId ??
    item?.media_mid;
  if (direct != null && String(direct).trim()) return String(direct).trim();
  const raw = String(item?.url || item?.songurl || item?.link || '');
  if (!raw) return '';
  if (/^meting:netease:[\w-]+$/i.test(raw)) return raw.split(':').pop();
  try {
    const u = new URL(raw, 'https://localhost/');
    const type = u.searchParams.get('type');
    const source = u.searchParams.get('server');
    if ((!source || source === 'netease') && (!type || type === 'url' || type === 'song')) {
      const id =
        u.searchParams.get('id') ||
        u.searchParams.get('songmid') ||
        u.searchParams.get('mid') ||
        u.searchParams.get('songid');
      if (id) return id;
    }
  } catch {
    // ignore invalid URL
  }
  const match = raw.match(/[?&](?:id|songmid|mid|songid)=([^&#]+)/i);
  return match ? decodeURIComponent(match[1]) : '';
}

function metingRows(data) {
  if (Array.isArray(data)) return data;
  const candidates = [
    data?.data,
    data?.result,
    data?.list,
    data?.data?.list,
    data?.result?.songs,
    data?.data?.song?.list,
    data?.data?.body?.song?.list,
    data?.songs,
  ];
  return candidates.find(Array.isArray) || [];
}

function normalizeTrack(x) {
  const id = metingSongId(x);
  if (!id) return null;
  const rawSrc = String(x.url || x.audio || '');
  const isResolver = /[?&]type=(?:url|song)(?:&|$)/i.test(rawSrc) || /\/api(?:\/|\?)/i.test(rawSrc);
  const src = /^https?:\/\//i.test(rawSrc) && !isResolver ? rawSrc : '';
  const artistValue = x.artist ?? x.author ?? x.singer ?? x.singers ?? '';
  const artist = Array.isArray(artistValue)
    ? artistValue
        .map((v) => (typeof v === 'string' ? v : v?.name || ''))
        .filter(Boolean)
        .join(' / ')
    : String(artistValue || '');
  const durationRaw = x.time ?? x.duration ?? x.interval ?? 0;
  const duration =
    typeof durationRaw === 'string' && durationRaw.includes(':')
      ? durationRaw
          .split(':')
          .map(Number)
          .reduce((a, n) => a * 60 + (Number(n) || 0), 0)
      : Number(durationRaw) || 0;

  return {
    songId: String(id),
    title: String(x.name || x.title || x.songname || x.song_name || `网易云歌曲 #${id}`),
    artist: artist || '未知歌手',
    album: String(x.album || x.albumname || x.album_name || x.albumTitle || ''),
    duration,
    cover: String(x.pic || x.cover || x.album_pic || x.albumPic || ''),
    src,
  };
}

export async function metingGet(type, id, opts = {}) {
  const pendingControllers = new Set();
  const reqs = MUSIC_APIS.map(async (api) => {
    const controller = new AbortController();
    pendingControllers.add(controller);
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const r = await fetch(metingUrl(type, id, api, opts), {
        signal: controller.signal,
        headers: {
          'User-Agent': 'Mozilla/5.0',
          Accept: 'application/json',
        },
      });
      if (!r.ok) return null;
      const data = await r.json();
      const rows = metingRows(data);
      const list = rows.map(normalizeTrack).filter(Boolean);
      return list.length ? list : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
      pendingControllers.delete(controller);
    }
  });

  try {
    const quick = await Promise.any(
      reqs.map((p) =>
        p.then((res) => {
          if (res && res.length) return res;
          throw new Error('empty');
        })
      )
    );
    pendingControllers.forEach((c) => c.abort());
    return quick;
  } catch {
    return [];
  }
}

export async function searchNeteaseSongs(query, { page = 1, limit = 10 } = {}) {
  const q = String(query || '').trim();
  if (!q) return [];
  return metingGet('search', q, { page, limit });
}

export async function resolveNeteaseSong(rawInput) {
  const expanded = await resolveShortUrlIfNeeded(rawInput);
  const songId = extractNeteaseId(expanded);
  if (!songId) return null;
  const rows = await metingGet('song', songId);
  if (rows.length > 0) {
    return rows[0];
  }
  return {
    songId: String(songId),
    title: `网易云歌曲 #${songId}`,
    artist: '未知歌手',
    album: '',
    duration: 0,
    cover: '',
    src: '',
  };
}
