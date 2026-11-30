import { STAR_ADJACENCY } from './constants.js';

/**
 * 使用 BFS 计算两个星系之间的最短路径距离
 * @param {number} fromStar 起点星系 (1..9)
 * @param {number} toStar 终点星系 (1..9)
 * @param {Set<number>|number[]} clearedStars 已被降维打击彻底清除的星系
 * @returns {number} 最短距离；若不可达则返回 -1
 */
export function getShortestDistance(fromStar, toStar, clearedStars = []) {
  const clearedSet = clearedStars instanceof Set ? clearedStars : new Set(clearedStars);
  if (fromStar === toStar) return 0;
  if (clearedSet.has(toStar)) return -1;

  const visited = new Set([fromStar]);
  const queue = [{ star: fromStar, dist: 0 }];

  while (queue.length > 0) {
    const { star, dist } = queue.shift();
    const neighbors = STAR_ADJACENCY[star] || [];
    for (const next of neighbors) {
      if (visited.has(next)) continue;
      if (clearedSet.has(next)) continue;
      if (next === toStar) return dist + 1;
      visited.add(next);
      queue.push({ star: next, dist: dist + 1 });
    }
  }

  return -1;
}

/**
 * 获取目标星系指定范围内的所有有效星系 ID
 * @param {number} targetStar
 * @param {number} range 1, 2, or 999/Infinity
 * @param {Set<number>|number[]} clearedStars
 * @returns {Set<number>}
 */
export function getStarsWithinRange(targetStar, range, clearedStars = []) {
  const clearedSet = clearedStars instanceof Set ? clearedStars : new Set(clearedStars);
  const result = new Set();
  if (!clearedSet.has(targetStar)) {
    result.add(targetStar);
  }
  if (range >= 999 || range === Infinity) {
    for (let s = 1; s <= 9; s++) {
      if (!clearedSet.has(s)) result.add(s);
    }
    return result;
  }

  const visited = new Set([targetStar]);
  const queue = [{ star: targetStar, dist: 0 }];
  while (queue.length > 0) {
    const { star, dist } = queue.shift();
    if (dist >= range) continue;
    const neighbors = STAR_ADJACENCY[star] || [];
    for (const next of neighbors) {
      if (visited.has(next) || clearedSet.has(next)) continue;
      visited.add(next);
      result.add(next);
      queue.push({ star: next, dist: dist + 1 });
    }
  }
  return result;
}
