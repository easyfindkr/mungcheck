import type { NextRequest } from 'next/server';
import { unlinkKakao } from '@/lib/kakao-unlink';

const STATUS = { done: 204, signed_out: 401, failed: 502 };

export async function POST(req: NextRequest) {
  const { NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, KAKAO_ADMIN_KEY } = process.env;
  const result = await unlinkKakao(req.headers.get('authorization'), {
    supabaseUrl: NEXT_PUBLIC_SUPABASE_URL,
    supabaseKey: NEXT_PUBLIC_SUPABASE_ANON_KEY,
    adminKey: KAKAO_ADMIN_KEY,
  });
  return new Response(null, { status: STATUS[result] });
}
