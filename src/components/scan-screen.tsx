'use client';

import { useRef, useState, type ChangeEvent } from 'react';
import type { Label } from '@/lib/label';
import { SAMPLES } from '@/lib/samples';
import { ProductSearch } from './product-search';
import { IconButton } from './result-actions';
import { DAILY_SCANS } from '@/lib/scan-limit-values';
import { card, ErrorNote, focus, PageTitle, primary, secondary, textButton } from './ui';

const ART_ROWS = [['조단백', '9%'], ['조지방', '1.8%'], ['나트륨', '0.12%'], ['수분', '15%']];

function LabelArt({ className }: { className: string }) {
  return (
    <div className={`bg-white text-left text-[13px] leading-snug ${className}`}>
      <p className="border-b-2 border-ink pb-2 font-bold">등록성분</p>
      {ART_ROWS.map(([name, value]) => (
        <p key={name} className="flex justify-between border-b border-line py-1.5">
          <span>{name}</span>
          <span className="tabular-nums">{value}</span>
        </p>
      ))}
      <p className="mt-2 text-muted">고구마, 대구살, 감자전분, 단호박 외</p>
    </div>
  );
}

function Analyzing({ preview, onCancel }: { preview: string; onCancel: () => void }) {
  // 브라우저가 열지 못하는 사진 형식이면 그림으로 대신한다.
  const [broken, setBroken] = useState(false);
  return (
    <main className="flex flex-col items-center pb-12 pt-4 text-center">
      <div className="relative h-80 w-64 overflow-hidden rounded-xl border border-line bg-white">
        {broken ? (
          <div aria-hidden="true"><LabelArt className="p-6" /></div>
        ) : (
          // 방금 고른 사진의 blob 주소라 next/image로 최적화할 수 없다.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="올린 성분표 사진" onError={() => setBroken(true)} className="h-full w-full object-cover" />
        )}
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[88px] animate-scan border-b-2 border-ok bg-gradient-to-b from-transparent to-ok/25 motion-reduce:translate-y-[116px] motion-reduce:animate-none"
        />
      </div>
      <h1 className="mt-10 text-[24px] font-bold" role="status">성분표를 확인하고 있어요</h1>
      <p className="mt-2 text-[16px] leading-relaxed text-muted">사진 확인 · 성분 추출 · 맞춤 기준 판독<br />사진 상태에 따라 시간이 달라질 수 있어요.</p>
      <button type="button" className={`${secondary} mt-6`} onClick={onCancel}>취소</button>
    </main>
  );
}

type Props = {
  /** 사진을 읽는 중이면 미리보기 주소 */
  preview: string | null;
  busy: boolean;
  error: string | null;
  onPhoto: (file: File) => void;
  onSample: (label: Label) => void;
  onProduct: (label: Label) => void;
  onCancel: () => void;
  /** 같은 사진으로 다시 시도할 수 있을 때만 있다. */
  onRetry: (() => void) | null;
  /** 글자가 작은 사진이라 멈췄다. 그대로 읽으면 확인 필요로 나온다. */
  smallText: boolean;
  /** 하루 횟수를 다 썼고 로그인하면 더 읽을 수 있을 때만 있다. */
  onLogin: (() => void) | null;
  /** 앞의 결과에서 못 읽은 부분을 더 찍는 중이면 있다. */
  adding: { missing: string[]; onBack: () => void } | null;
  /** 이 판독에 쓰는 반려견 정보. note는 무엇을 기준으로 보는지다. */
  dog: { name: string; note: string };
  onEditProfile: () => void;
};

export function ScanScreen({ preview, busy, error, onPhoto, onSample, onProduct, onCancel, onRetry, smallText, onLogin, adding, dog, onEditProfile }: Props) {
  const camera = useRef<HTMLInputElement>(null);
  const album = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) onPhoto(file);
  };

  if (preview) return <Analyzing key={preview} preview={preview} onCancel={onCancel} />;

  return (
    <main className="pb-12">
      {adding ? (
        <PageTitle description={`못 읽은 것: ${adding.missing.join(', ')}. 같은 제품에서 그 부분만 화면에 가득 차게 찍어 주세요.`}>
          못 읽은 부분을
          <br />더 찍어 주세요
        </PageTitle>
      ) : (
        <>
          <section aria-label="반려견 정보" className="mb-6 flex items-start justify-between gap-3 border-b border-line pb-5">
            <div className="min-w-0">
              <p className="text-[17px] font-bold">{dog.name}</p>
              <p className="mt-1 text-[15px] leading-relaxed text-muted">{dog.note}</p>
            </div>
            <div className="-mr-2.5 -mt-2 shrink-0"><IconButton icon="edit" name="반려견 정보 수정" tooltip="수정" onClick={onEditProfile} /></div>
          </section>
          <PageTitle oneLine description="등록성분과 원재료명이 한 장에 들어오면 가장 정확합니다. 글자가 작으면 가까이 찍어 주세요.">
            포장 뒷면을 찍어 주세요
          </PageTitle>
        </>
      )}

      {error && (
        <ErrorNote>
          <p>{error}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className={`${secondary} mb-1 mt-3 w-full text-ink`}>{smallText ? '이대로 읽기 (확인 필요로 나옵니다)' : '같은 사진으로 다시 시도'}</button>
          )}
          {onLogin && <button type="button" onClick={onLogin} className={`${secondary} mb-1 mt-3 w-full text-ink`}>로그인하러 가기</button>}
        </ErrorNote>
      )}

      <div
        className={`mt-8 p-5 ${card} ${dragging ? '!border-accent' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const file = e.dataTransfer.files[0];
          if (file) onPhoto(file);
        }}
      >
        <div aria-hidden="true" className="relative flex h-[200px] items-center justify-center overflow-hidden rounded-lg bg-photo">
          <LabelArt className="w-[168px] -rotate-3 p-4 shadow-[6px_8px_0_var(--color-line-strong)]" />
          <span className="absolute left-4 top-4 size-6 border-l-2 border-t-2 border-accent-text" />
          <span className="absolute right-4 top-4 size-6 border-r-2 border-t-2 border-accent-text" />
          <span className="absolute bottom-4 left-4 size-6 border-b-2 border-l-2 border-accent-text" />
          <span className="absolute bottom-4 right-4 size-6 border-b-2 border-r-2 border-accent-text" />
        </div>
        <button type="button" className={`${primary} mt-5`} onClick={() => camera.current?.click()}>카메라로 촬영하기</button>
        <button type="button" className={`${secondary} mt-2.5 w-full`} onClick={() => album.current?.click()}>사진 올리기</button>
        <input ref={camera} type="file" accept="image/*" capture="environment" className="hidden" onChange={pick} aria-label="카메라로 촬영" />
        <input ref={album} type="file" accept="image/*" className="hidden" onChange={pick} aria-label="사진 선택" />
        <p className="mt-4 text-[14px] leading-relaxed text-muted">사진 분석: 비회원 하루 {DAILY_SCANS.guest}장 · 로그인 시 {DAILY_SCANS.member}장</p>
        <p className="mt-2 text-[14px] leading-relaxed text-faint">사진은 성분 분석을 위해 외부 AI 서비스로 전송됩니다. 원본 사진은 얌얌체크에 저장하지 않으며, 처리·보관은 해당 제공업체의 정책을 따릅니다. 제품명과 성분은 반려견 정보 없이 제품 자료로 모읍니다.</p>
      </div>

      {adding ? (
        <button type="button" className={`${textButton} mt-6 w-full`} onClick={adding.onBack}>앞의 결과로 돌아가기</button>
      ) : (
        <>
          <ProductSearch busy={busy} onUse={onProduct} onPhoto={() => camera.current?.click()} />

          <h2 className="mt-12 text-[19px] font-bold">샘플 성분표로 바로 테스트하기</h2>
          <div className="mt-4 divide-y divide-line border-y border-line">
            {SAMPLES.map((sample) => (
              <button
                key={sample.title}
                type="button"
                onClick={() => onSample(sample.label)}
                disabled={busy}
                className={`flex min-h-[76px] w-full items-center justify-between gap-4 py-4 text-left ${focus}`}
              >
                <span>
                  <span className="block text-[17px] font-semibold">{sample.title}</span>
                  <span className="mt-0.5 block text-[14px] text-faint">{sample.description}</span>
                </span>
                <svg width="20" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true" className="shrink-0">
                  <path d="M0 6h18M13 1l5 5-5 5" />
                </svg>
              </button>
            ))}
          </div>
        </>
      )}
    </main>
  );
}
