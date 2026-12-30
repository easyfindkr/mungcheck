import { after, NextResponse, type NextRequest } from 'next/server';
import { AllModelsFailed, type FailureKind } from '@/lib/ai-failure';
import { extractLabel } from '@/lib/ai-extractor';
import { submitProduct } from '@/lib/product-cache';
import { parseProfile, type PetProfile } from '@/lib/profile';
import { assess } from '@/lib/rule-engine';
import { loadRules } from '@/lib/rule-store';
import { LIMIT_MESSAGE, returnScan, takeScan } from '@/lib/scan-limit';

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

// 503은 같은 사진으로 다시 시도하는 버튼을 보여 주고, 429는 보여 주지 않는다(scan-client.ts).
// 하루 한도는 태평양 시간 자정에 초기화된다. 한국 시간으로 겨울에는 오후 5시, 여름에는 오후 4시다.
const AI_FAILURES: Partial<Record<FailureKind, [message: string, status: number]>> = {
  busy: ['AI 서버가 붐벼 성분표를 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503],
  timeout: ['AI 응답이 너무 늦어 성분표를 읽지 못했습니다. 다시 시도해 주세요.', 503],
  rate: ['짧은 시간에 판독 요청이 많아 성분표를 읽지 못했습니다. 1분쯤 뒤 다시 시도해 주세요.', 503],
  daily: ['오늘은 이용자가 많아 얌얌체크 전체가 읽을 수 있는 사진 수를 모두 썼습니다. 한국 시간 오후 5시 이후에 다시 시도해 주세요. 제품 이름으로 찾기는 계속 쓸 수 있습니다.', 429],
};

const fail = (error: string, status: number, code?: 'limit_guest' | 'limit_member') => NextResponse.json({ error, code }, { status });

/** 로그인하지 않은 브라우저의 하루 횟수를 세는 임의 번호 */
const GUEST_COOKIE = 'mungcheck-scan';
const DAY_SECONDS = 24 * 60 * 60;

// 파일 이름이나 브라우저가 보낸 형식 대신 실제 내용으로 이미지 형식을 확인한다.
function detectImageType(bytes: Buffer): string | null {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'image/jpeg';
  if (bytes.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))) return 'image/png';
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}

function parseJson(value: FormDataEntryValue | null | undefined): unknown {
  try {
    return typeof value === 'string' ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  const formData = await req.formData().catch(() => null);
  const image = formData?.get('image');
  // 브라우저가 글자가 너무 작다고 알린 사진은 확인된 결과로 쓰지 않는다(text-size.ts).
  const smallText = formData?.get('smallText') === '1';
  const profile = parseProfile(parseJson(formData?.get('profile')));

  if (!(image instanceof File)) return fail('분석할 이미지가 없습니다. 다시 촬영하거나 선택해 주세요.', 400);
  if (!profile) return fail('반려견 정보를 확인할 수 없습니다. 프로필을 다시 선택해 주세요.', 400);
  if (image.size > MAX_IMAGE_BYTES) return fail('사진 용량이 너무 큽니다. 다른 사진으로 시도해 주세요.', 413);

  const bytes = Buffer.from(await image.arrayBuffer());
  const mimeType = detectImageType(bytes);
  if (!mimeType) return fail('이 사진 형식은 읽을 수 없습니다. JPG나 PNG 사진으로 올려 주세요.', 415);

  const usage = { url: process.env.NEXT_PUBLIC_SUPABASE_URL, key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, secret: process.env.GEMINI_API_KEY };
  const known = req.cookies.get(GUEST_COOKIE)?.value;
  const guestId = known && /^[0-9a-f-]{36}$/.test(known) ? known : crypto.randomUUID();
  const ticket = await takeScan({ authorization: req.headers.get('authorization'), guestId, address: req.headers.get('x-real-ip') }, usage);
  if (!ticket.allowed) return fail(LIMIT_MESSAGE[ticket.reason], 429, ticket.reason === 'member' ? 'limit_member' : 'limit_guest');

  const response = await read({ bytes, mimeType, smallText, profile });
  if (!response.ok) after(() => returnScan(ticket.keys, usage));
  if (guestId !== known) response.cookies.set(GUEST_COOKIE, guestId, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/api/analyze', maxAge: DAY_SECONDS });
  return response;
}

async function read({ bytes, mimeType, smallText, profile }: { bytes: Buffer; mimeType: string; smallText: boolean; profile: PetProfile }): Promise<NextResponse> {
  try {
    const [{ label, agreed, readers }, rules] = await Promise.all([extractLabel({ base64: bytes.toString('base64'), mimeType }, !smallText), loadRules()]);
    // 두 번 읽은 결과가 다르면 다른 이용자가 볼 자료로 모으지 않는다.
    if (agreed) after(() => submitProduct(label, bytes));
    return NextResponse.json({ label, assessment: assess(label, profile, rules), readers });
  } catch (err) {
    console.error('Label extraction failed:', err);
    if (err instanceof AllModelsFailed) {
      const [message, status] = AI_FAILURES[err.kind] ?? ['성분표를 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 502];
      return fail(`${message} (오류 번호 ${err.code})`, status);
    }
    return fail('성분표를 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 502);
  }
}
