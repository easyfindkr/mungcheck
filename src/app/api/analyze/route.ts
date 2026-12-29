import { NextRequest, NextResponse } from 'next/server';
import { GoogleGenerativeAI } from '@google/generative-ai';

export async function POST(req: NextRequest) {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { error: 'GEMINI_API_KEY 환경변수가 설정되지 않았습니다.' },
        { status: 500 }
      );
    }

    const formData = await req.formData();
    const imageFile = formData.get('image') as File | null;
    const breed = (formData.get('breed') as string) || '반려견';
    const age = (formData.get('age') as string) || '미상';
    const conditionsRaw = (formData.get('conditions') as string) || '[]';
    const allergiesRaw = (formData.get('allergies') as string) || '[]';

    if (!imageFile) {
      return NextResponse.json(
        { error: '분석할 이미지가 없습니다. 다시 촬영하거나 선택해 주세요.' },
        { status: 400 }
      );
    }

    let conditions: string[] = [];
    let allergies: string[] = [];
    try {
      conditions = JSON.parse(conditionsRaw);
      allergies = JSON.parse(allergiesRaw);
    } catch {
      conditions = [];
      allergies = [];
    }

    // 이미지를 Base64로 변환
    const arrayBuffer = await imageFile.arrayBuffer();
    const base64Data = Buffer.from(arrayBuffer).toString('base64');
    const mimeType = imageFile.type || 'image/jpeg';

    const genAI = new GoogleGenerativeAI(apiKey);
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash' });

    const prompt = `
당신은 반려견 간식 성분표 판독 도우미 '멍체크'입니다.
첨부된 사진(강아지 간식/사료 포장지 뒷면)을 읽고, 아래 반려견 프로필에 맞춰 JSON 형식으로만 분석 결과를 반환하세요.

[반려견 프로필]
- 견종: ${breed}
- 나이: ${age}세
- 주의할 취약점: ${conditions.length > 0 ? conditions.join(', ') : '없음'}
- 알러지 및 질환: ${allergies.length > 0 ? allergies.join(', ') : '없음'}

[중요 판정 규칙]
1. 제품명을 사진에서 명확히 읽을 수 없으면 절대 추측하지 말고 반드시 "미확인 제품"이라고 적으세요.
2. 사진이 흐리거나, 앞면만 찍혔거나, 등록성분(조지방·조단백 등) 또는 원재료명이 보이지 않아 정보가 부족하면:
   - 절대 "safe"(안심)로 판정하지 마세요.
   - 반드시 status를 "caution"(주의)으로 설정하세요.
   - headline에 "성분표 정보를 충분히 확인하지 못했습니다."라고 안내하세요.
   - reasons에 "조지방·나트륨 등 핵심 수치가 보이지 않아 정확한 안전 여부를 단정하기 어렵습니다."와 "포장지 뒷면의 등록성분과 원재료명이 선명하게 보이도록 다시 촬영해 주세요."를 포함하세요.
3. 사진에 없는 영양 성분 수치는 절대 지어내지 말고 "확인 불가"로 표기하세요.
4. 알러지 유발 원료(예: 닭고기 알러지인데 닭고기 포함)나 고지방/고나트륨이 명확히 확인되면 "danger"(급여 주의)로 판정하세요.
5. 모든 핵심 성분과 원재료명이 선명하게 보이고, 취약점·알러지에 걸리는 요소가 없을 때만 "safe"(안심)로 판정하세요.
6. 수의학적 진단이나 처방처럼 단정하지 말고, 표시된 성분표 기반의 일반 정보로 설명하세요.

[응답 JSON 스키마]
반드시 아래 JSON 형식만 출력하세요. 다른 설명 문장이나 마크다운은 넣지 마세요.
{
  "product_name": "제품명 또는 미확인 제품",
  "status": "safe" | "caution" | "danger",
  "headline": "한 줄 핵심 요약",
  "reasons": ["판단 이유 1", "판단 이유 2"],
  "nutrients": {
    "protein": "조단백 수치 또는 확인 불가",
    "fat": "조지방 수치 또는 확인 불가",
    "sodium": "나트륨 수치 또는 확인 불가",
    "phosphorus": "인 수치 또는 확인 불가"
  },
  "flagged_ingredients": ["주의가 필요한 원재료명 (없으면 빈 배열 [])"]
}
`.trim();

    const response = await model.generateContent([
      prompt,
      {
        inlineData: {
          data: base64Data,
          mimeType,
        },
      },
    ]);

    const rawText = response.response.text().trim();

    // ```json ... ``` 코드블록이 섞여 와도 안전하게 제거
    const cleanedText = rawText
      .replace(/^```json\s*/i, '')
      .replace(/^```\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    let parsed;
    try {
      parsed = JSON.parse(cleanedText);
    } catch {
      // JSON 파싱 실패 시 안전하게 '주의' 결과로 폴백
      return NextResponse.json({
        product_name: '미확인 제품',
        status: 'caution',
        headline: '성분표를 정확히 판독하지 못했습니다.',
        reasons: [
          '사진이 흐리거나 성분표 영역이 잘려 있어 자동 판독에 실패했습니다.',
          '등록성분과 원재료명이 밝고 선명하게 보이도록 다시 촬영해 주세요.',
        ],
        nutrients: {
          protein: '확인 불가',
          fat: '확인 불가',
          sodium: '확인 불가',
          phosphorus: '확인 불가',
        },
        flagged_ingredients: [],
      });
    }

    // 필수 값 보정 안전장치
    const safeStatus =
      parsed.status === 'safe' || parsed.status === 'caution' || parsed.status === 'danger'
        ? parsed.status
        : 'caution';

    const nutrients = {
      protein: parsed.nutrients?.protein || '확인 불가',
      fat: parsed.nutrients?.fat || '확인 불가',
      sodium: parsed.nutrients?.sodium || '확인 불가',
      phosphorus: parsed.nutrients?.phosphorus || '확인 불가',
    };

    // 핵심 수치가 대부분 '확인 불가'인데 safe로 내려온 경우 caution으로 강제 보정
    const unknownCount = Object.values(nutrients).filter((v) => v === '확인 불가').length;
    const finalStatus = safeStatus === 'safe' && unknownCount >= 3 ? 'caution' : safeStatus;

    return NextResponse.json({
      product_name: parsed.product_name || '미확인 제품',
      status: finalStatus,
      headline:
        parsed.headline ||
        (finalStatus === 'caution'
          ? '성분 정보가 부족하여 주의가 필요합니다.'
          : '성분표 분석이 완료되었습니다.'),
      reasons: Array.isArray(parsed.reasons) && parsed.reasons.length > 0
        ? parsed.reasons
        : ['표시된 성분표를 기준으로 확인했습니다.'],
      nutrients,
      flagged_ingredients: Array.isArray(parsed.flagged_ingredients)
        ? parsed.flagged_ingredients
        : [],
    });
  } catch (err) {
    console.error('Analyze API Error:', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `분석 중 오류가 발생했습니다: ${err.message}`
            : '분석 중 알 수 없는 오류가 발생했습니다.',
      },
      { status: 500 }
    );
  }
}
