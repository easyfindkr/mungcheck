// AI 호출이 실패한 이유를 나누고, 붐비거나 한도가 찬 모델 대신 다음 모델로 넘어간다.

/**
 * busy: 서버 혼잡이나 장애(5xx, 408), timeout: 응답이 너무 늦음,
 * rate: 짧은 시간의 요청 한도(429), daily: 하루 한도(429),
 * no_model: 쓸 수 없는 모델(404), other: 다시 해도 소용없는 오류
 */
export type FailureKind = 'busy' | 'timeout' | 'rate' | 'daily' | 'no_model' | 'other';
export type Attempt = { model: string; kind: FailureKind; status: number | null; quota: string | null };

/** 모든 모델이 실패했다. attempts에 모델마다 실패한 이유가 순서대로 있다. */
export class AllModelsFailed extends Error {
  readonly attempts: Attempt[];
  constructor(attempts: Attempt[]) {
    super(`All models failed: ${attempts.map((a) => `${a.model}=${a.status ?? a.kind}${a.quota ? `(${a.quota})` : ''}`).join(', ')}`);
    this.attempts = attempts;
  }

  /** 보호자에게 알릴 이유. 하나라도 곧 풀릴 수 있으면 그것을 고른다. */
  get kind(): FailureKind {
    const last = [...new Map(this.attempts.map((a) => [a.model, a.kind])).values()];
    return (['timeout', 'busy', 'rate', 'daily', 'other', 'no_model'] as const).find((kind) => last.includes(kind)) ?? 'other';
  }

  /** 화면에 작게 보여 줄 오류 번호. 예: "503, 429D" */
  get code(): string {
    const short = ({ kind, status }: Attempt) => (kind === 'daily' ? '429D' : kind === 'timeout' ? 'T' : String(status ?? 'X'));
    return [...new Set(this.attempts.map(short))].join(', ');
  }
}

type ApiError = { status?: unknown; name?: unknown; message?: unknown; errorDetails?: unknown };

function quotaIds(details: unknown): string[] {
  if (!Array.isArray(details)) return [];
  return details.flatMap((d) => (Array.isArray(d?.violations) ? d.violations : [])).flatMap((v) => (typeof v?.quotaId === 'string' ? [v.quotaId] : []));
}

export function classify(error: unknown): Omit<Attempt, 'model'> {
  const { status, name, message, errorDetails } = (error ?? {}) as ApiError;
  const text = typeof message === 'string' ? message : '';
  if (typeof status !== 'number') {
    const timedOut = name === 'AbortError' || /abort|timed? ?out/i.test(text);
    return { kind: timedOut ? 'timeout' : 'other', status: null, quota: null };
  }
  if (status === 429) {
    const quota = quotaIds(errorDetails).join(' ') || null;
    // 하루 한도인데도 "1초 뒤 재시도"라고 답하는 경우가 있어 재시도 시간은 보지 않는다.
    return { kind: /per ?day|daily/i.test(quota ?? text) ? 'daily' : 'rate', status, quota };
  }
  if (status === 408 || status >= 500) return { kind: 'busy', status, quota: null };
  return { kind: status === 404 ? 'no_model' : 'other', status, quota: null };
}

const ROUND_DELAY_MS = 2000;
// 이보다 오래 걸렸으면 보호자를 더 기다리게 하지 않는다.
const MAX_ELAPSED_MS = 20_000;

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * 모델을 차례로 한 번씩 쓰고, 붐비는 모델만 잠시 뒤 한 번 더 쓴다.
 * 한도는 모델마다 따로 있고 다시 요청할 때마다 줄어들 수 있어, 한도가 찬 모델은 다시 부르지 않는다.
 */
export async function tryModels<T>(
  models: string[],
  work: (model: string) => Promise<T>,
  { wait = sleep, now = Date.now }: { wait?: (ms: number) => Promise<void>; now?: () => number } = {}
): Promise<{ result: T; model: string; attempts: Attempt[] }> {
  const startedAt = now();
  const attempts: Attempt[] = [];
  let candidates = models;
  for (let round = 0; round < 2 && candidates.length > 0; round++) {
    if (round > 0) await wait(ROUND_DELAY_MS * (1 + Math.random() * 0.25));
    const busy: string[] = [];
    for (const model of candidates) {
      if (attempts.length > 0 && now() - startedAt > MAX_ELAPSED_MS) throw new AllModelsFailed(attempts);
      try {
        return { result: await work(model), model, attempts };
      } catch (error) {
        const attempt = { model, ...classify(error) };
        // 응답 형식 오류나 프로그램 오류는 상태 번호가 없다. 원래 오류를 그대로 알린다.
        if (attempt.kind === 'other' && attempt.status === null) throw error;
        attempts.push(attempt);
        if (attempt.kind === 'other') throw new AllModelsFailed(attempts);
        if (attempt.kind === 'busy') busy.push(model);
      }
    }
    candidates = busy;
  }
  throw new AllModelsFailed(attempts);
}
