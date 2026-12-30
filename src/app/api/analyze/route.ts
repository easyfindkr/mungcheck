import { NextResponse, type NextRequest } from 'next/server';
import { extractLabel } from '@/lib/ai-extractor';
import { parseProfile } from '@/lib/profile';
import { isTemporary } from '@/lib/retry';
import { assess } from '@/lib/rule-engine';

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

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
  const profile = parseProfile(parseJson(formData?.get('profile')));

  if (!(image instanceof File)) return fail('분석할 이미지가 없습니다. 다시 촬영하거나 선택해 주세요.', 400);
  if (!profile) return fail('반려견 정보를 확인할 수 없습니다. 프로필을 다시 선택해 주세요.', 400);
  if (image.size > MAX_IMAGE_BYTES) return fail('사진 용량이 너무 큽니다. 다른 사진으로 시도해 주세요.', 413);

  const bytes = Buffer.from(await image.arrayBuffer());
  const mimeType = detectImageType(bytes);
  if (!mimeType) return fail('이 사진 형식은 읽을 수 없습니다. JPG나 PNG 사진으로 올려 주세요.', 415);

  try {
    const label = await extractLabel({ base64: bytes.toString('base64'), mimeType });
    return NextResponse.json({ label, assessment: assess(label, profile) });
  } catch (err) {
    console.error('Label extraction failed:', err);
    if (isTemporary(err)) {
      return fail('지금 AI 이용량이 많아 성분표를 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 503);
    }
    return fail('성분표를 읽지 못했습니다. 잠시 뒤 다시 시도해 주세요.', 502);
  }
}
