// AI 서버가 잠시 붐빌 때 간격을 늘려 가며 다시 시도한다.

const DELAYS_MS = [1000, 2000, 4000];
// 이보다 오래 걸렸으면 보호자를 더 기다리게 하지 않는다.
const MAX_ELAPSED_MS = 20_000;

/** 요청 과다(429), 시간 초과(408), 서버 쪽 오류(5xx)는 잠시 뒤 풀릴 수 있다. */
export function isTemporary(error: unknown): boolean {
  const status = (error as { status?: unknown } | null)?.status;
  return typeof status === 'number' && (status === 408 || status === 429 || status >= 500);
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export async function withRetry<T>(work: () => Promise<T>, wait: (ms: number) => Promise<void> = sleep): Promise<T> {
  const startedAt = Date.now();
  for (let attempt = 0; ; attempt++) {
    try {
      return await work();
    } catch (error) {
      const outOfTries = attempt >= DELAYS_MS.length || Date.now() - startedAt > MAX_ELAPSED_MS;
      if (outOfTries || !isTemporary(error)) throw error;
      // 여러 사람이 동시에 다시 요청하지 않도록 간격을 조금씩 다르게 한다.
      await wait(DELAYS_MS[attempt] * (1 + Math.random() * 0.25));
    }
  }
}
