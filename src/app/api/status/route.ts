import { connection } from 'next/server';
import { getReaderNames } from '@/lib/ai-extractor';
import { loadRules } from '@/lib/rule-store';

// 미리보기에서 환경 변수가 적용됐는지 확인하는 주소. 공개 사이트에서는 열리지 않고, 키 값은 보여 주지 않는다.

async function check(url: string, headers: Record<string, string>): Promise<string> {
  try {
    const res = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
    if (res.ok) return '정상';
    return res.status === 401 || res.status === 403 ? `키가 맞지 않음 (${res.status})` : `연결 실패 (${res.status})`;
  } catch {
    return '연결 실패 (응답 없음)';
  }
}

export async function GET() {
  await connection();
  if (process.env.VERCEL_ENV === 'production') return new Response('Not found', { status: 404 });

  const { GEMINI_API_KEY, GROQ_API_KEY, NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, KAKAO_ADMIN_KEY } = process.env;
  const missing = '환경 변수 없음';
  const [gemini, groq, supabase, kakao, { rules, version }] = await Promise.all([
    GEMINI_API_KEY ? check('https://generativelanguage.googleapis.com/v1beta/models?pageSize=1', { 'x-goog-api-key': GEMINI_API_KEY }) : missing,
    GROQ_API_KEY ? check('https://api.groq.com/openai/v1/models', { Authorization: `Bearer ${GROQ_API_KEY}` }) : missing,
    NEXT_PUBLIC_SUPABASE_URL && NEXT_PUBLIC_SUPABASE_ANON_KEY
      ? check(`${NEXT_PUBLIC_SUPABASE_URL}/rest/v1/breeds?select=id&limit=1`, { apikey: NEXT_PUBLIC_SUPABASE_ANON_KEY })
      : missing,
    KAKAO_ADMIN_KEY ? check('https://kapi.kakao.com/v1/user/ids?limit=1', { Authorization: `KakaoAK ${KAKAO_ADMIN_KEY}` }) : missing,
    loadRules(),
  ]);
  const lines = [`Gemini: ${gemini}`, `Groq: ${groq}`, `Supabase: ${supabase}`, `카카오 어드민 키: ${kakao}`, `판독 순서: ${getReaderNames().join(', ') || '없음'}`, `판독 기준: ${version.startsWith('db') ? 'Supabase' : '코드의 기본 규칙'} ${rules.length}개 (${version})`];
  return new Response(lines.join('\n'), { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } });
}
