import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('image') as File | null;
    const breed = (formData.get('breed') as string) || '믹스견';
    const age = (formData.get('age') as string) || '10';
    const conditions = (formData.get('conditions') as string) || '[]';
    const allergies = (formData.get('allergies') as string) || '[]';

    if (!file) {
      return NextResponse.json({ error: '이미지가 없습니다.' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const base64Image = Buffer.from(bytes).toString('base64');

    const prompt = `
당신은 반려견 사료 및 간식의 원재료명과 등록성분표를 객관적으로 분석하는 데이터 파싱 엔진입니다.
수의학적 진단이나 처방 표현("먹여도 됩니다", "치료됩니다")은 절대 사용하지 말고, 표시된 성분과 사용자의 반려견 프로필을 대조해 사실 기반으로만 판독하세요.

[반려견 정보]
- 견종: ${breed}
- 나이: ${age}세
- 주의 질환/취약점: ${conditions}
- 알러지 항목: ${allergies}

[판독 기준]
- safe (안심): 주의 질환 관련 과다 성분 및 알러지 유발 원료가 확인되지 않음
- caution (주의): 노령견 또는 선택 질환 기준으로 주의가 필요한 성분(예: 췌장염-고지방, 신장/심장-고나트륨/고인)이나 흔한 알러지 의심 원료가 포함됨
- danger (급여 주의): 강아지 유해 성분(자일리톨 등) 또는 사용자가 직접 체크한 알러지 원료가 명확히 포함됨

반드시 마크다운 코드블록 없이 순수 JSON 객체로만 응답하세요.
{
  "product_name": "추출된 제품명 (불명확하면 '미확인 제품')",
  "status": "safe | caution | danger",
  "headline": "한 줄 요약",
  "reasons": ["구체적 이유 1", "구체적 이유 2"],
  "nutrients": {
    "protein": "조단백 수치 또는 '표기 없음'",
    "fat": "조지방 수치 또는 '표기 없음'",
    "sodium": "나트륨 수치 또는 '표기 없음'",
    "phosphorus": "인 수치 또는 '표기 없음'"
  },
  "flagged_ingredients": ["주의가 필요한 원재료명"],
  "search_keywords_for_alt": ["대체 상품 검색용 키워드"]
}`;

    const apiKey = process.env.GEMINI_API_KEY;
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: file.type || 'image/jpeg',
                    data: base64Image,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            response_mime_type: 'application/json',
          },
        }),
      }
    );

    const data = await response.json();

    if (!response.ok || data.error) {
      console.error('Gemini API Error:', data);
      return NextResponse.json(
        { error: `Gemini 에러: ${data.error?.message || response.statusText}` },
        { status: 500 }
      );
    }

    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;

    if (!rawText) {
      console.error('Unexpected Gemini Response:', JSON.stringify(data));
      return NextResponse.json(
        { error: '분석 결과를 받지 못했습니다.' },
        { status: 500 }
      );
    }

    const result = JSON.parse(rawText);
    return NextResponse.json(result);
  } catch (error) {
    console.error('Analyze error:', error);
    return NextResponse.json(
      { error: '분석 중 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}