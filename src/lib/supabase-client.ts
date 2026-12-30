import { createClient, type SupabaseClient } from '@supabase/supabase-js';

// 기록 저장과 로그인이 함께 쓰는 Supabase 연결. 세션은 이 브라우저에 저장된다.

let client: SupabaseClient | null = null;

/** 환경 변수가 없으면 null이고, 그때 앱은 브라우저 저장만으로 동작한다. */
export function supabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!client && url && key) client = createClient(url, key, { auth: { flowType: 'pkce' } });
  return client;
}

/** 이미 다른 계정으로 바뀐 뒤에 이전 사용자의 권한으로 요청할 때 쓴다. */
export function supabaseAs(accessToken: string): SupabaseClient {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { accessToken: async () => accessToken });
}
