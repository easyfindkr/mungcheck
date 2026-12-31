# 얌얌체크 개발 인수인계 — Start Here

- 프로젝트: 얌얌체크 (YamYamCheck / 저장소 mungcheck)
- 문서 버전: v1.0 | 기준일: 2026-12-31 (KST)
- 상태: 인수인계 초안 · 디자인 검토 및 코드 반영 전
- 코드 검토 기준: GitHub main [d02f780](https://github.com/easyfindkr/mungcheck/commit/d02f78017e82650923dd4580ec269b839823b7f8)

## 목적
ChatGPT, Claude, Codex 등 도구를 바꾸어도 같은 제품 기준으로 작업하기 위한 저장소 내 문서의 단일 진입점이다. 기존 프로젝트를 이어서 개발한다.

## 먼저 읽을 순서
1. [AGENTS.md](../AGENTS.md) — 작업의 제약·안전 원칙
2. [PRD.md](PRD.md) — 확정 사항, 초기 범위, 미결정 항목
3. [UI-UX-SPEC.md](UI-UX-SPEC.md) — Figma, 화면별 구현 및 인수 조건
4. [RULE-ENGINE.md](RULE-ENGINE.md) — 현재 판독 규칙 및 개선 기준
5. [AI-PROVIDER.md](AI-PROVIDER.md) — 교체 가능한 추출 API, 품질/비용
6. [DATABASE-SCHEMA.md](DATABASE-SCHEMA.md) — 데이터 모델, 권한, 캐시
7. [DEVELOPMENT-ROADMAP.md](DEVELOPMENT-ROADMAP.md) — 브랜치 및 단계별 실행
8. [TEST-PLAN.md](TEST-PLAN.md) — 회귀/안전/통합 테스트
9. [CHANGELOG.md](CHANGELOG.md) — 결정과 변경 기록

## 연결 자산
- 서비스: https://www.yamyamcheck.com/
- GitHub: https://github.com/easyfindkr/mungcheck — 현재 코드 원본
- Figma 개선본 v1.0: https://www.figma.com/design/COkkEhSv1fpVz6YX6gEAH6/Pet-food?node-id=40-1131 (23개 화면, 프로토타입은 예시)
- Figma 기존 원본: https://www.figma.com/design/COkkEhSv1fpVz6YX6gEAH6/Pet-food?node-id=34-238
- Supabase: 기존 프로젝트 (관리 콘솔은 권한 있는 계정에서 확인)
- Vercel: 기존 프로젝트 (관리 콘솔은 권한 있는 계정에서 확인)

## 작업 첫 단계
Codex에서 실제 체크아웃·git status를 확인하고 문서와 현재 최신 코드를 비교한다. 원본 Figma 및 운영 사이트 유지. 디자인 승인 후 feature/ui-ux-v1 브랜치에서 P0 UI 변경부터 착수. 새 프로젝트 생성 금지.

## 문서 설치
2026-12-31 GitHub 앱 권한을 해결하여 문서 전용 브랜치 docs/yamyamcheck-v1에 반영한다. main에 병합되기 전에는 기존 운영 기준에 자동 적용되지 않는다. 저장소 루트의 AGENTS.md는 기존 Next.js 생성 블록을 유지하며 프로젝트 지침을 추가한 제안이다. 최신 AGENTS.md에 다른 변경이 있다면 덮어쓰지 말고 병합한다. docs/ 내 같은 이름의 파일이 존재하면 먼저 비교한다. 코드·DB·환경변수 변경은 포함하지 않는다.
