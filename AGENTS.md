<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->


## 얌얌체크 프로젝트 작업 지침 (v1.0)

- 서비스 기획과 개발 명세는 [docs/README.md](docs/README.md)부터 읽는다. Product Owner는 Hank다.
- 기존 제품과 데이터, 로그인/PWA 흐름을 재사용한다. 전체 재작성·프레임워크 교체·DB 초기화 금지. 새 요구는 현재 코드부터 조사하고 구현/예정/검토 필요를 구분한다.
- 작업 전 git status와 현재 브랜치 확인; 사용자의 변경을 삭제하거나 되돌리지 않는다. 작업 브랜치 예: feature/ui-ux-v1. main 직접 변경, DB 마이그레이션 실행, 운영 배포는 담당자 승인 및 백업/복구 계획 후 실행한다.
- 서비스 표시명은 얌얌체크, 도메인은 yamyamcheck.com. 저장소/기존 내부 키 mungcheck는 호환성 때문에 함부로 변경하지 않는다.
- 최종 Figma 검토 대상: https://www.figma.com/design/COkkEhSv1fpVz6YX6gEAH6/Pet-food?node-id=40-1131 — 원본 34-238는 보존한다. 개선본은 디자인 검토 전이며 코드에 자동 반영되지 않는다.
- AI는 라벨 읽기/JSON 추출만 수행한다. 판독은 기존 Rule Engine(결정론적 규칙). AI를 교체해도 판독 의미가 변하면 안 된다.
- 일반 참고 정보 서비스이며 진단/처방/안전 보증 금지. 견종/나이의 호발 질환을 실제 진단 또는 선택된 질환으로 자동 변환 금지. 미입력·미표기·불명확 값을 0 또는 없음으로 처리 금지.
- 공개 자료의 질환별 수치는 출처가 확인된 참고 수준에서만 사용한다. 기존 원칙: 기준 초과는 최대 황색, 미초과도 녹색 금지. 검수 전 상태 및 근거를 사용자에 명시한다. 새로운 의학 수치/규칙은 검증 전 활성화하지 않는다.
- 확인된 유해 원료 및 실제 확인된 알레르기 우선; 의심 알레르기/기피 성분과 구분. 빨강·회색·황색·녹색 의미 유지. 미확인 사례는 보수적으로 처리하고 원인 목록 보존.
- 추천 기준은 성분과 근거이며 수수료와 분리. 승인 제품만 검색/비교. 처방식 임의 대체 금지. 제휴 문구를 표시하고 미확인 상품 정보/링크 생성 금지.
- API 키/비밀/원본 사용자 사진/개인정보를 Git 또는 로그에 올리지 않는다. 환경변수 이름은 문서화해도 값은 넣지 않는다. 로컬 프로필과 신원/제품 캐시를 분리한다.
- 테스트: package.json의 npm run lint, npm test, npm run build를 실행하고 결과/실패 원인을 기록한다. 실제 서비스 변경 전 Preview에서 사용자 흐름과 권한 검증. 문서만 변경하면 해당 사실을 명시한다.
- 불일치 발견 시 임의 추정으로 구현하지 말고 docs/CHANGELOG.md 및 명세에 근거와 결정을 적는다. 실제 데이터 출처·라이선스·수의학적 검수 상태를 별도로 관리한다.
