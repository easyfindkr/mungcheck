This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.

## 환경 변수

Vercel에서 Production과 Preview 둘 다에 넣고, 바꾼 뒤에는 새로 배포해야 적용됩니다. 미리보기의 `/api/status`에서 적용 여부를 볼 수 있습니다.

| 이름 | 용도 |
| --- | --- |
| `GEMINI_API_KEY` | 성분표 판독. 하루 판독 횟수를 셀 때 이용자 번호를 가리는 데도 쓰므로, 바꾸면 그날 횟수가 새로 시작됨 |
| `GROQ_API_KEY`, `GROQ_MODEL` | 둘 다 넣을 때만 쓰는 예비 판독. `qwen/qwen3.8-27b`는 작은 한글에서 없는 원료를 지어내 끔. 다시 쓰면 스캔 화면의 전송 안내에 Groq을 적어야 함 |
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` | 견종 목록, 스캔 기록, 선택 로그인 |
| `GEMINI_MODEL`, `GEMINI_FALLBACK_MODELS` | 선택 사항. 판독 모델을 바꿀 때만 사용 |
| `KAKAO_ADMIN_KEY` | 카카오로 로그인한 사용자가 계정을 삭제할 때 카카오 연결을 끊는 데 사용. 없으면 카카오 계정을 삭제할 수 없음. 서버 전용이므로 `NEXT_PUBLIC_`을 붙이지 않음 |

## 판독 기준 고치기

판독 기준은 Supabase의 `assessment_rules` 테이블에 있습니다. 대시보드의 Table Editor에서 고치면 5분 안에 앱에 반영됩니다. 앱 이용자는 읽기만 할 수 있습니다.

- 끄기: `enabled`를 `false`로 바꿉니다. 줄을 지우면 코드에 든 기본 규칙이 다시 쓰입니다.
- 원료 추가: `check_kind`를 `ingredient_terms`로 하고 `ingredient_name`과 `ingredient_terms`에 이름과 낱말을 적습니다.
- 수치 추가: `check_kind`를 `nutrient_limit`로 합니다. 출처 이름과 https 주소가 없으면 저장되지 않고, 결과는 주의(`amber`)까지만 내립니다.
- Supabase에 연결하지 못하면 마지막으로 읽은 기준이나 `src/lib/assessment-rules.ts`의 기본 규칙으로 판정합니다.

## 제품 자료 승인하기

사진에서 제품명과 성분표를 끝까지 읽으면 `product_labels` 테이블에 검토 대기로 쌓입니다. 같은 사진을 두 번 읽은 결과가 다르거나 사진 두 장을 합친 것은 쌓이지 않습니다. 포장과 비교해 맞으면 `approved`를 `true`로 바꿉니다. 승인한 제품만 스캔 화면의 "제품 이름으로 찾기"에 나옵니다.

- `photo_count`는 같은 성분으로 읽힌 서로 다른 사진 수입니다. 클수록 잘못 읽었을 가능성이 낮습니다.
- 이름이 같아도 성분이 다르면 따로 쌓입니다. 리뉴얼한 제품은 새 줄을 승인하고 옛 줄의 승인을 풀어 주세요.
- 1년 동안 다시 확인되지 않은 제품은 찾기에 나오지 않습니다.

## 대체 상품 추천하기

`product_recommendations` 테이블에 줄을 넣으면 판정이 녹색이 아닌 결과 아래에 추천합니다. `product_id`에는 승인한 `product_labels`의 `id`를 넣습니다.

- 스캔한 제품과 같은 기준으로 판정해, 그 반려견에게 확인된 주의사항이 없는 제품만 최대 3개 보여 줍니다. 순서는 원재료가 비슷한 정도로 정하며 수수료는 보지 않습니다.
- 구매처가 있으면 `seller`(예: 쿠팡)와 `purchase_url`을 함께 넣습니다. 수수료를 받는 링크면 `affiliate`를 `true`로 둡니다. 화면에 수수료 안내가 나옵니다.
- 그만 추천하려면 `active`를 `false`로 바꿉니다.
- 미리보기에서는 등록한 제품이 없을 때 가상 제품을 "예시"로 표시해 보여 줍니다. 공개 사이트에는 나오지 않습니다.

## 선택 로그인

- 로그인하지 않아도 모든 기능을 씁니다. Supabase에서 Google 로그인을 켜면 기록 화면에 로그인 버튼이 나오고, 끄면 사라집니다.
- 로그인하면 이 브라우저의 기록을 계정에 올린 뒤 이전 익명 사용자를 지웁니다(`src/lib/account.ts`).
- 계정 삭제에는 `supabase/migrations/20261230113000_delete_own_account.sql`이 필요합니다.
- Authentication의 Redirect URLs에 앱 주소가 있어야 로그인 뒤 돌아옵니다. 도메인을 바꾸면 여기에도 더합니다.
- 카카오는 Supabase의 맞춤 제공자 `custom:kakao`(OIDC, 발급자 `https://kauth.kakao.com`, 범위 `openid profile_nickname`, 이메일 선택)로 연결합니다. 기본 제공 Kakao는 비즈 앱에서만 되는 이메일을 늘 요청하므로 쓰지 않습니다.
- 카카오와 Google 계정은 이메일로 이어지지 않아 서로 다른 계정입니다.
