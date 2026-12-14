export const samplers = {
  k_euler_ancestral: 'Euler Ancestral',
  k_euler: 'Euler',
  k_dpmpp_2m: 'DPM++ 2M',
  k_dpmpp_2s_ancestral: 'DPM++ 2S Ancestral',
  k_dpmpp_sde: 'DPM++ SDE',
};

export const defaults = { steps: 23, scale: 5, sampler: 'k_euler_ancestral' };
export const maxSeed = 2 ** 32 - 1;
export const maxScale = 8;
// Keep binary uploads below the Socket.IO packet limit even with polling.
export const imageChunkSize = 512 * 1024;
export const formats = { portrait: [832, 1216], landscape: [1216, 832], square: [1024, 1024] };

export function validateSettings({ steps, scale, seed, sampler }) {
  if (!Number.isInteger(steps) || steps < 1 || steps > 28) return '采样步数须为 1–28 的整数';
  if (!Number.isFinite(scale) || scale < 1 || scale > maxScale || !Number.isInteger(scale * 10)) {
    return `引导强度须在 1–${maxScale} 之间，最多一位小数`;
  }
  if (seed !== undefined && (!Number.isInteger(seed) || seed < 1 || seed > maxSeed)) {
    return '种子须为 1–4294967295 的整数，留空则随机生成';
  }
  if (typeof sampler !== 'string' || !Object.hasOwn(samplers, sampler)) return '请选择有效的采样器';
}
