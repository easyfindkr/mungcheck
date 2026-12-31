import type { Metadata } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Brand, focus } from '@/components/ui';

export const metadata: Metadata = {
  title: '개인정보 처리방침 | 얌얌체크',
  description: '얌얌체크가 다루는 정보와 보관 기간, 지우는 방법을 알려 드립니다.',
};

const OPERATOR = { name: '연홍석', email: 'easyfind.kr@gmail.com', effectiveDate: '2026년 12월 31일' };

const link = `font-semibold underline underline-offset-4 ${focus}`;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-9">
      <h2 className="text-[18px] font-bold">{title}</h2>
      <div className="mt-2.5 space-y-2.5">{children}</div>
    </section>
  );
}

function Items({ rows }: { rows: [term: string, detail: ReactNode][] }) {
  return (
    <dl className="divide-y divide-line border-y border-line">
      {rows.map(([term, detail]) => (
        <div key={term} className="py-3.5">
          <dt className="font-semibold text-ink">{term}</dt>
          <dd className="mt-1">{detail}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function PrivacyPage() {
  return (
    <div className="mx-auto min-h-screen max-w-[480px] px-5">
      <header className="flex min-h-11 items-center pb-10 pt-6"><Brand /></header>
      <main className="pb-14 text-[15px] leading-relaxed text-body">
        <h1 className="text-[28px] font-bold leading-tight tracking-[-0.02em] text-ink">개인정보 처리방침</h1>
        <p className="mt-5">얌얌체크는 로그인하지 않아도 쓸 수 있고, 서비스에 필요한 정보만 다룹니다.</p>

        <Section title="1. 다루는 정보와 쓰는 곳">
          <Items
            rows={[
              ['성분표 사진', '제품명과 성분을 읽는 데 씁니다. 얌얌체크는 원본 사진을 저장하지 않습니다. 같은 사진을 두 번 세지 않으려고, 사진으로 되돌릴 수 없는 확인 값만 남깁니다.'],
              ['반려견 정보', '견종, 나이, 성별, 질환, 알레르기, 피하고 싶은 원료와 질환 질문에 고른 답은 지금 쓰는 브라우저에 저장합니다. 성별은 화면 색을 정하는 데만 쓰고 서버로 보내지 않습니다. 판정과 추천을 할 때 질환과 알레르기, 피하고 싶은 원료를 서버로 보내지만 서버에 저장하지 않습니다.'],
              ['스캔 기록', '확인한 제품의 성분과 판정, 확인한 때를 저장합니다. 로그인하지 않으면 임의로 만든 번호로, 로그인하면 계정으로 구분합니다. 즐겨찾기 표시는 지금 쓰는 브라우저에만 저장합니다.'],
              ['로그인 정보(선택)', 'Google로 로그인하면 이메일 주소, 이름, 프로필 사진 주소, Google 계정 번호를 받습니다. 카카오로 로그인하면 닉네임과 회원 번호를 받고, 이메일은 받지 않습니다. 본인의 기록을 구분하고 어느 계정으로 로그인했는지 보여 주는 데 씁니다. 비밀번호는 받지 않습니다.'],
              ['판독 횟수', '하루에 읽을 수 있는 사진 수를 지키는 데 씁니다. 로그인하면 계정 번호를, 로그인하지 않으면 하루짜리 쿠키의 임의 번호와 IP 주소를 되돌릴 수 없는 값으로 바꿔 횟수와 함께 저장합니다. 지난 날의 값은 그 뒤 누군가 사진을 읽을 때 지웁니다.'],
              ['접속 기록', 'IP 주소, 브라우저 종류, 접속한 때가 서버 운영 기록으로 자동으로 남아 오류 확인과 보안에 쓰입니다.'],
            ]}
          />
          <p>사진에서 읽은 제품명과 성분은 이용자와 반려견 정보 없이 제품 자료로 모읍니다. 성분표만 나오게 찍고, 이름이나 주소가 적힌 송장은 함께 찍지 마세요.</p>
        </Section>

        <Section title="2. AI가 읽는 사진">
          <p>사진은 Google의 Gemini로 보내 글자를 읽습니다. 지금 쓰는 무료 서비스에서는 보낸 사진과 읽은 결과를 Google이 자사 제품 개선과 AI 학습에 쓸 수 있습니다. 반려견 정보와 로그인 정보는 Gemini로 보내지 않습니다.</p>
          <p>원하지 않으면 사진을 찍지 말고 스캔 화면의 &lsquo;제품 이름으로 찾기&rsquo;를 써 주세요. 이미 보낸 사진은 얌얌체크가 저장하지 않아 따로 찾거나 지울 수 없습니다.</p>
          <p>AI가 잘못 읽을 수 있습니다. 결과 화면의 수정 버튼으로 고칠 수 있고, 잘못된 내용은 아래 문의처로 알려 주세요.</p>
        </Section>

        <Section title="3. 보관 기간과 삭제">
          <Items
            rows={[
              ['스캔 기록', '기록 화면에서 지우거나 계정을 삭제하면 바로 지웁니다.'],
              ['로그인 정보', '기록 화면의 ‘계정 삭제’를 누르면 스캔 기록과 함께 바로 지웁니다. 카카오로 로그인했으면 카카오와의 연결도 끊습니다. 카카오에서만 연결을 끊으면 얌얌체크의 기록은 남으니, 지우려면 ‘계정 삭제’를 눌러 주세요.'],
              ['브라우저에 저장한 정보', '브라우저의 방문 기록과 사이트 데이터를 지우면 사라집니다.'],
            ]}
          />
          <p>지운 자료는 되살릴 수 없습니다. 로그인하지 않고 쓰다가 브라우저 데이터를 지우면 서버의 기록이 누구의 것인지 알 수 없어 찾아 드릴 수 없습니다.</p>
        </Section>

        <Section title="4. 서비스 운영을 맡긴 곳과 국외 이전">
          <p>개인정보를 팔거나 광고 회사에 넘기지 않습니다. 서비스 운영에 필요한 일을 아래 회사에 맡기며, 이용할 때 인터넷으로 암호화해 보냅니다.</p>
          <Items
            rows={[
              ['Supabase, Inc. (미국)', '로그인 처리와 스캔 기록 저장. 자료는 한국(서울)에 있는 서버에 저장합니다. 계정이나 기록을 지울 때까지 보관합니다.'],
              ['Vercel Inc. (미국)', '웹사이트 운영. 접속 기록과, 판정하는 동안의 사진과 반려견 정보를 처리합니다. 접속 기록은 Vercel이 정한 기간 동안 보관합니다.'],
              ['Google LLC (미국)', '사진에서 글자 읽기와 Google 로그인. 보관 기간은 Google의 정책을 따릅니다.'],
              ['주식회사 카카오 (한국)', '카카오 로그인. 보관 기간은 카카오의 정책을 따릅니다.'],
            ]}
          />
          <p>Google로 사진을 보내고 싶지 않으면 제품 이름으로 찾기를, Google이나 카카오 로그인을 원하지 않으면 로그인 없이 이용해 주세요.</p>
        </Section>

        <Section title="5. 쇼핑몰 링크와 공유 링크">
          <p>추천 제품의 링크를 누르면 쿠팡으로 이동합니다. 얌얌체크는 반려견 정보나 로그인 정보를 쿠팡에 보내지 않습니다. 이동한 뒤에는 쿠팡의 개인정보 처리방침이 적용됩니다.</p>
          <p>결과를 공유하면 링크 안에 제품 성분과 등록한 질환, 알레르기가 들어가고, 링크를 받은 사람은 누구나 볼 수 있습니다.</p>
        </Section>

        <Section title="6. 브라우저 저장소">
          <p>반려견 정보, 스캔 기록, 로그인 상태를 기억하려고 브라우저 저장소를 씁니다. 광고를 위한 추적에는 쓰지 않습니다. 브라우저 설정에서 막거나 지울 수 있지만, 그러면 정보를 기억하지 못합니다.</p>
        </Section>

        <Section title="7. 이용자의 권리">
          <p>자신의 정보를 보거나 고치고, 지우거나, 처리를 멈추라고 요구할 수 있습니다. 기록은 기록 화면에서 직접 보고 지울 수 있고, 그 밖의 요청은 문의처로 보내 주세요.</p>
          <p>만 14세 미만의 로그인 정보는 받지 않습니다.</p>
          <p>개인정보 침해로 도움이 필요하면 개인정보침해신고센터(국번 없이 118)나 개인정보분쟁조정위원회(1833-6972)에 문의할 수 있습니다.</p>
        </Section>

        <Section title="8. 안전하게 지키는 방법">
          <p>자료를 암호화해 주고받고, 스캔 기록은 본인만 볼 수 있게 접근을 막아 둡니다.</p>
        </Section>

        <Section title="9. 운영자와 문의처">
          <p>개인정보 보호책임자: {OPERATOR.name}</p>
          <p>이메일: <a className={link} href={`mailto:${OPERATOR.email}`}>{OPERATOR.email}</a></p>
          <p>시행일: {OPERATOR.effectiveDate}</p>
          <p>내용이 바뀌면 이 화면에서 미리 알려 드립니다.</p>
        </Section>

        <Link href="/" className={`mt-10 inline-flex min-h-11 items-center text-[15px] ${link}`}>얌얌체크로 돌아가기</Link>
      </main>
    </div>
  );
}
