# 개발 로드맵 및 Git 작업 절차

- 프로젝트: 얌얌체크 (YamYamCheck / 저장소 mungcheck)
- 문서 버전: v1.0 | 기준일: 2026-12-31 (KST)
- 상태: 기획/디자인 개선 완료; 실제 개발 승인 및 환경 접근 확인 전
- 코드 검토 기준: GitHub main [d02f780](https://github.com/easyfindkr/mungcheck/commit/d02f78017e82650923dd4580ec269b839823b7f8)

## 1. 지금까지 확인된 상태
- GitHub main 코드에 Next.js 16.5.3, React 19.3.1, Tailwind 4, Supabase/Gemini SDK, 기존 스캔/판독/캐시/기록/PWA/선택 로그인 구현 존재.
- Rule Engine·Groq 예비 어댑터·제품 승인·추천 로직은 새로 만들 필요 없음. 현재 코드의 동작을 유지하며 개선.
- Figma 23개 개선본 완료. 사용자 승인 및 코드 반영은 아직 안 함. 실제 Supabase/Vercel 권한 및 라이브 기능 검증은 미완료.
- GitHub 앱 설치 범위를 easyfindkr/mungcheck로 설정하여 쓰기 권한 문제를 해결했고, 문서 전용 브랜치 docs/yamyamcheck-v1을 생성했다. main 병합과 실제 개발/운영 배포는 별도 승인 필요.

## 2. 단계별 작업
| 단계 | 산출물 | 완료 기준 |
|---|---|---|
| 0 | 인수인계 문서/기준 | repo 최신 상태와 문서 대조, 충돌 없이 저장 |
| 1 | Figma 승인 | Hank 확인, 주요 UX와 P0 확정 |
| 2 | Frontend 개선 | profile-first 간소화, 미입력 상태, scan/reason/record, PWA 회귀 테스트 |
| 3 | Rule Engine 품질 | 상태 우선순위, 출처 표시/검수 상태, 누락·모호성 테스트 |
| 4 | 데이터 조사·적용 | 원문 확인/라이선스/연령·견종 데이터 정규화, 공개 참고 수준 적용 |
| 5 | AI 및 캐시 | 기존 어댑터 벤치마크/교체 설정, 비용·품질 계측, 쿼터 보안 |
| 6 | 제휴/DB | 승인 후보 실제 링크, 정책 및 RLS, 기록/즐겨찾기 |
| 7 | QA·Preview | 실제 기기/포장·사용자 흐름, 리포트 및 버그 수정 |
| 8 | 승인 후 출시 | 운영 배포/모니터링, 롤백/변경기록 |

## 3. 작업 규칙
1. 실제 프로젝트 폴더 열기 또는 권한 있는 repo clone. git status, branch, HEAD 확인, 사용자의 미커밋 변경 보존. 기존 AGENTS.md Next.js 생성 블록 유지.
2. 문서 전용 브랜치 docs/yamyamcheck-v1의 PR을 검토한다. 최신 AGENTS.md와 충돌 여부 확인 후 승인된 방식으로 병합. main 직접 수정 금지.
3. 디자인 승인 후 feature/ui-ux-v1 브랜치에서 단계 2 작업. 단계별 작은 커밋, PR 설명: 목적/변경/테스트/위험/롤백. 한 번에 UI·DB·AI를 모두 변경 금지.
4. npm run lint / npm test / npm run build. 필요한 추가 테스트 구현. 설치된 Next.js 버전 문서를 읽는다. 테스트 실패를 무시하지 않는다.
5. Vercel Preview (환경변수/DB 종류 확인), Hank에게 확인 링크 제공. Preview 자동 배포 여부/비용 확인. 승인 전 production merge/deploy 금지.
6. 데이터/판독 규칙 변경은 별도 운영 승인, 마이그레이션 백업 및 복구. Git 커밋/배포 ID/룰 버전 기록.

## 4. 다음 Codex 요청 예시
'AGENTS.md와 docs/README.md부터 읽고 최신 GitHub 코드 및 Figma 개선본을 비교해. 소스 코드는 아직 변경하지 말고 P0 UI 구현 파일 매핑, 예상 변경 파일, 테스트 및 미결정 사항을 작성해. 기존 Rule Engine·DB·로그인·PWA를 그대로 유지해. 운영 배포는 하지 마.'

## 5. 미결정/검증 필요
Figma 최종 승인, 운영 예산, 실제 제휴 가입/URL, AI 가격/한도 최신 확인 및 벤치마크 결과, 수의학적 검수 진행 방식, 실제 DB 권한 및 보안, 캐시/쿼터 정책(한국 기준 리셋 등), 구독/가족 공유 범위.
