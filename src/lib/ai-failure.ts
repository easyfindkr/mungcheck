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

// 이만큼 기다려도 답이 없으면 다음 모델도 함께 부른다.
const HEDGE_MS = 10_000;
// 붐비는 모델을 다시 부르기 전에 쉬는 시간
const RETRY_MS = 2_000;
// 보호자를 이보다 오래 기다리게 하지 않는다.
const DEADLINE_MS = 50_000;

/**
 * 모델을 차례로 부르고 가장 먼저 온 답을 쓴다. 실패하면 바로, 답이 늦으면 앞 모델을 기다리면서 다음 모델을 부른다.
 * 붐비는 모델만 한 번 더 부른다. 한도는 모델마다 따로 있어, 한도가 찬 모델은 다시 부르지 않는다.
 * 답이 정해지면 signal로 남은 요청을 취소한다.
 */
export function tryModels<T>(
  models: string[],
  work: (model: string, signal: AbortSignal) => Promise<T>,
  { hedgeMs = HEDGE_MS, retryMs = RETRY_MS, deadlineMs = DEADLINE_MS } = {}
): Promise<{ result: T; model: string; attempts: Attempt[] }> {
  return new Promise((resolve, reject) => {
    const attempts: Attempt[] = [];
    const queue = models.map((model) => ({ model, retry: false }));
    const running = new Set<string>();
    const controller = new AbortController();
    let nextTimer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;
    let brokenResponse: { error: unknown } | null = null;

    const settle = (report: () => void) => {
      settled = true;
      clearTimeout(nextTimer);
      clearTimeout(deadline);
      report();
      controller.abort();
    };
    const giveUp = () => settle(() => reject(brokenResponse ? brokenResponse.error : new AllModelsFailed(attempts)));

    const startNext = () => {
      const next = queue.shift();
      if (!next) return;
      const { model, retry } = next;
      running.add(model);
      work(model, controller.signal).then(
        (result) => {
          if (!settled) settle(() => resolve({ result, model, attempts }));
        },
        (error) => {
          if (settled) return;
          running.delete(model);
          const attempt = { model, ...classify(error) };
          if (attempt.kind === 'other') {
            // 다시 해도 소용없으니 새로 부르지 않고, 이미 부른 모델의 답만 기다린다.
            queue.length = 0;
            // 응답 형식 오류나 프로그램 오류는 상태 번호가 없다. 원래 오류를 그대로 알린다.
            if (attempt.status === null) brokenResponse ??= { error };
          }
          attempts.push(attempt);
          if (attempt.kind === 'busy' && !retry) queue.push({ model, retry: true });
          if (queue.length > 0) schedule(queue[0].retry ? retryMs : 0);
          else if (running.size === 0) giveUp();
        }
      );
      schedule(hedgeMs);
    };
    const schedule = (ms: number) => {
      clearTimeout(nextTimer);
      nextTimer = setTimeout(startNext, ms);
    };

    const deadline = setTimeout(() => {
      for (const model of running) attempts.push({ model, kind: 'timeout', status: null, quota: null });
      giveUp();
    }, deadlineMs);
    if (models.length === 0) giveUp();
    else startNext();
  });
}
