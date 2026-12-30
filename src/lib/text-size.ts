// 사진 속 작은 글자의 줄 간격을 잰다. 사진 전체 크기로는 글자 크기를 알 수 없다.
// 사진을 작은 칸으로 나누고, 글자 줄과 빈 줄이 되풀이되는 간격을 칸마다 찾는다.

const TILE_WIDTH = 64;
const TILE_HEIGHT = 120;
const MIN_PITCH = 5;
const MAX_PITCH = 40;
/** 되풀이가 이만큼 뚜렷해야 글줄로 본다. */
const MIN_CORRELATION = 0.35;
const MIN_RISE = 0.2;
/** 글자가 있다고 볼 최소 명암 변화(0~255) */
const MIN_CONTRAST = 6;

function tilePitch(profile: Float32Array): number | null {
  const n = profile.length;
  const mean = profile.reduce((sum, v) => sum + v, 0) / n;
  if (mean < MIN_CONTRAST) return null;
  let power = 0;
  for (const v of profile) power += (v - mean) ** 2;
  if (power === 0) return null;
  const correlation = (lag: number) => {
    let sum = 0;
    for (let i = 0; i + lag < n; i++) sum += (profile[i] - mean) * (profile[i + lag] - mean);
    return (sum / (n - lag)) * (n / power);
  };
  let [before, here] = [correlation(MIN_PITCH - 1), correlation(MIN_PITCH)];
  let valley = Math.min(correlation(MIN_PITCH - 2), before);
  for (let lag = MIN_PITCH; lag <= MAX_PITCH; lag++) {
    const after = correlation(lag + 1);
    // 글줄이면 줄 사이 빈 곳에서 뚜렷이 어긋났다가 다음 줄에서 다시 맞는다.
    if (here >= MIN_CORRELATION && here > before && here >= after && here - valley >= MIN_RISE) {
      // 바탕의 잡티는 우연히 한 번 맞을 수 있어, 그다음 줄에서도 되풀이되는지 본다.
      const next = Math.max(correlation(2 * lag - 1), correlation(2 * lag), correlation(2 * lag + 1));
      return next >= MIN_CORRELATION * 0.7 ? lag : null;
    }
    valley = Math.min(valley, here);
    [before, here] = [here, after];
  }
  return null;
}

/** 칸마다 찾은 줄 간격(픽셀). 여러 줄이 이어진 글이 없는 칸은 뺀다. */
export function linePitches(gray: ArrayLike<number>, width: number, height: number): number[] {
  const pitches: number[] = [];
  for (let top = 0; top + TILE_HEIGHT <= height; top += TILE_HEIGHT / 2) {
    for (let left = 0; left + TILE_WIDTH < width; left += TILE_WIDTH / 2) {
      const profile = new Float32Array(TILE_HEIGHT);
      for (let y = 0; y < TILE_HEIGHT; y++) {
        let sum = 0;
        const row = (top + y) * width + left;
        for (let x = 0; x < TILE_WIDTH; x++) sum += Math.abs(gray[row + x + 1] - gray[row + x]);
        profile[y] = sum / TILE_WIDTH;
      }
      const pitch = tilePitch(profile);
      if (pitch !== null) pitches.push(pitch);
    }
  }
  return pitches;
}

// 실물 포장 사진 한 장을 줄여 가며 맞춘 값이다. 원재료 줄 간격이 10픽셀일 때는 AI가 없는 원료를 지어냈고, 14픽셀부터는 대체로 맞게 읽었다.
const SMALL_PITCH = 13;
const SMALL_TILES = 6;
const MIN_LONG_SIDE = 320;

/** AI가 원료를 지어낼 만큼 글자가 작은지. 흐린 사진은 찾지 못하며, 글줄을 찾지 못하면 작다고 하지 않는다. */
export const isTextTooSmall = (gray: ArrayLike<number>, width: number, height: number) =>
  Math.max(width, height) < MIN_LONG_SIDE || linePitches(gray, width, height).filter((pitch) => pitch <= SMALL_PITCH).length >= SMALL_TILES;
