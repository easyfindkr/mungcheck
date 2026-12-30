import { createClient } from '@supabase/supabase-js';

export type Breed = {
  id: string;
  name_ko: string;
  name_en: string;
  default_conditions: string[] | null;
};

// DB에 연결하지 못할 때 쓰는 기본 3종
export const FALLBACK_BREEDS: Breed[] = [
  { id: 'yorkshire_terrier', name_ko: '요크셔테리어', name_en: 'Yorkshire Terrier', default_conditions: ['슬개골/관절', '기관지 협착', '간/대사'] },
  { id: 'maltese', name_ko: '말티즈', name_en: 'Maltese', default_conditions: ['슬개골/관절', '눈물/안구', '간/대사'] },
  { id: 'poodle', name_ko: '푸들 (토이/미니어처)', name_en: 'Poodle', default_conditions: ['슬개골/관절', '눈/백내장', '귀/피부 알러지'] },
];

export async function loadBreeds(): Promise<Breed[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return FALLBACK_BREEDS;
  const { data, error } = await createClient(url, key)
    .from('breeds')
    .select('id, name_ko, name_en, default_conditions')
    .order('name_ko', { ascending: true });
  return !error && data?.length ? data : FALLBACK_BREEDS;
}
