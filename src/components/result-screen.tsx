'use client';

import Link from 'next/link';
import { Fragment, useRef, useState } from 'react';
import { PUBLIC_SOURCES, type Status } from '@/lib/assessment-rules';
import { formatNutrient, NUTRIENT_NAMES, type Label, type NutrientId } from '@/lib/label';
import { missingParts } from '@/lib/label-merge';
import { describeConversion } from '@/lib/nutrient-conversion';
import { UNKNOWN_PRODUCT, VET_NOTICE } from '@/lib/messages';
import type { Assessment, Finding } from '@/lib/rule-engine';
import { vetQuestions } from '@/lib/vet-questions';
import { isUnchecked, summarizeProfile, type DogProfile } from '@/lib/saved-profile';
import { Recommended } from './recommended';
import { LabelEditor } from './label-editor';
import { ResultActions } from './result-actions';
import { card, ErrorNote, focus, notice, primary, secondary, Signal, textButton, TONE, verdictTone } from './ui';

export type LabelSource = 'photo' | 'merged' | 'sample' | 'edited' | 'history' | 'product' | 'shared';
const SOURCE_NOTE: Record<LabelSource, string> = {
  photo: '사진에서 읽은 값입니다. 포장과 같은지 한 번 확인해 주세요.',
  merged: '사진 두 장에서 읽은 값을 합쳤습니다. 포장과 같은지 한 번 확인해 주세요.',
  sample: '화면을 시험하기 위한 가상 제품입니다.',
  edited: '보호자가 고친 값이 들어 있습니다.',
  history: '저장한 성분표를 지금 등록한 반려견 정보로 다시 판정했습니다.',
  product: '저장된 제품 자료입니다. 보호자가 포장과 같다고 확인했습니다.',
  shared: '보낸 분이 확인한 성분표입니다.',
};

// 표기가 없어도 늘 보여 주는 항목
const KEY_NUTRIENTS: NutrientId[] = ['protein', 'fat', 'sodium', 'phosphorus', 'moisture', 'calories'];

function Reason({ finding }: { finding: Finding }) {
  const tone = TONE[finding.status];
  return (
    <li className="flex gap-3">
      <span aria-hidden="true" className={`mt-[7px] size-2.5 shrink-0 rounded-full ${tone.fill}`} />
      <div className="text-[15px] leading-relaxed text-body">
        <p className="text-[16px] font-bold leading-normal text-ink">
          <span className={tone.text}>{tone.label}</span> · {finding.title}
        </p>
        <p className="mt-0.5">{finding.detail}</p>
        {finding.ingredients.length > 0 && <p>원재료 표기: {finding.ingredients.join(', ')}</p>}
        {finding.more && (
          <details className="mt-0.5">
            <summary className={`inline-flex min-h-11 cursor-pointer items-center text-[14px] font-semibold underline underline-offset-4 ${focus}`}>자세히</summary>
            <p>{finding.more}</p>
            {finding.reference && (
              <p>
                출처:{' '}
                <a href={finding.reference.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">{finding.reference.name}</a>
              </p>
            )}
          </details>
        )}
      </div>
    </li>
  );
}

function LabelTable({ label }: { label: Label }) {
  const rows = [
    ...KEY_NUTRIENTS.flatMap((id) => label.nutrients.find((n) => n.id === id) ?? []),
    ...label.nutrients.filter((n) => !KEY_NUTRIENTS.includes(n.id) && n.state !== 'not_declared'),
  ];
  return (
    <table className="mt-3 w-full border-t-2 border-line-strong text-[15px]">
      <thead className="bg-photo text-[14px] text-faint">
        <tr className="border-b border-line">
          <th scope="col" className="py-2.5 pl-2 text-left font-medium">항목</th>
          <th scope="col" className="py-2.5 text-left font-medium">표기</th>
          <th scope="col" className="py-2.5 pr-2 text-right font-medium">환산</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((n) => (
          <tr key={n.id} className="border-b border-line">
            <th scope="row" className="whitespace-nowrap py-3.5 pl-2 pr-3 text-left font-semibold">{NUTRIENT_NAMES[n.id]}</th>
            <td className={`py-3.5 pr-3 tabular-nums ${n.state === 'declared' ? '' : 'text-faint'}`}>{formatNutrient(n)}</td>
            <td className="py-3.5 pr-2 text-right tabular-nums text-faint">{describeConversion(label, n.id) ?? '-'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Ingredients({ label, findings, editable }: { label: Label; findings: Finding[]; editable: boolean }) {
  // 판정 근거는 중요한 순서로 정렬되어 있으므로 처음 나온 것을 쓴다.
  const flags = new Map<string, Finding>();
  for (const finding of findings) {
    for (const name of finding.ingredients) if (!flags.has(name)) flags.set(name, finding);
  }
  return (
    <>
      <h3 className="mt-8 text-[17px] font-bold">원재료</h3>
      <p className="mt-3 text-[16px] leading-[2]">
        {label.ingredients.length === 0 && `읽은 원재료가 없습니다. ${editable ? '원재료명이 보이게 다시 찍거나 연필 모양의 수정 버튼을 눌러 적어 주세요.' : '포장에서 직접 확인해 주세요.'}`}
        {label.ingredients.map((name, i) => {
          const flag = flags.get(name);
          return (
            <Fragment key={name}>
              {i > 0 && ', '}
              {flag ? <mark className={`rounded px-1.5 py-0.5 font-semibold ${TONE[flag.status].soft} ${TONE[flag.status].text}`}>{name}</mark> : name}
            </Fragment>
          );
        })}
      </p>
      {label.uncertainIngredients && (
        <p className="mt-3 text-[15px] leading-relaxed text-muted">글자가 흐려 확실하지 않은 표기: {label.uncertainIngredients.join(', ')}</p>
      )}
      {flags.size > 0 && (
        <dl className={`mt-4 divide-y divide-line px-4 ${card}`}>
          {[...flags].map(([name, flag]) => (
            <div key={name} className="flex justify-between gap-4 py-3 text-[15px]">
              <dt className={`font-semibold ${TONE[flag.status].text}`}>{name}</dt>
              <dd className="text-right text-body">{flag.title}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}

function Recovery({ missing, onScan, onAddPhoto, onType }: { missing: string[]; onScan: () => void; onAddPhoto: () => void; onType: () => void }) {
  return (
    <section aria-labelledby="recovery" className={`mt-5 p-5 ${card}`}>
      <h2 id="recovery" className="text-[17px] font-bold">아직 읽지 못한 부분이 있습니다</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-body">{missing.join(', ')}</p>
      <button type="button" className={`${primary} mt-4`} onClick={onScan}>다시 스캔하기</button>
      <button type="button" className={`${secondary} mt-2.5 w-full`} onClick={onAddPhoto}>못 읽은 부분만 더 찍기</button>
      <button type="button" className={`${textButton} mt-2 w-full`} onClick={onType}>직접 입력하기</button>
      <p className="mt-2 border-t border-line pt-4 text-[14px] leading-relaxed text-muted">
        글자가 작으면 원재료명 부분만 화면에 가득 차게 찍어 주세요. 포장을 평평하게 펴고 빛이 비치지 않게 하면 더 잘 읽힙니다.
      </p>
    </section>
  );
}

/** 질환을 등록하면 추천 상품 대신 보여 준다. */
function VetQuestions({ questions }: { questions: string[] }) {
  return (
    <section aria-labelledby="vet-questions" className="mt-12">
      <h2 id="vet-questions" className="text-[20px] font-bold">수의사에게 물어볼 내용</h2>
      <p className="mt-1 text-[15px] leading-relaxed text-muted">질환별 적합성을 확인할 근거가 부족해 상품을 추천하지 않아요. 성분표를 보여 주며 수의사에게 확인하세요.</p>
      <ul className={`mt-4 divide-y divide-line px-4 ${card}`}>
        {questions.map((question) => <li key={question} className="py-4 text-[16px] leading-relaxed">{question}</li>)}
      </ul>
    </section>
  );
}

/** 판독 기준의 출처. 눌렀을 때만 출처 목록을 보여 준다. */
function Sources() {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-8 border-t border-line pt-3 text-[14px] leading-relaxed text-faint">
      <p>
        공개 자료(
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`min-h-11 px-0.5 font-semibold underline underline-offset-4 ${focus}`}>출처</button>
        )를 바탕으로 한 판독 기준.
      </p>
      {open && (
        <div className="pb-1">
          <ul>
            {PUBLIC_SOURCES.map(({ name, url }) => (
              <li key={url}>
                <a href={url} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-11 items-center underline underline-offset-4 ${focus}`}>{name}</a>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p>공개 자료 기반 참고 판독 · 수의학적 검수 전</p>
    </div>
  );
}

type Props = {
  profile: DogProfile;
  label: Label;
  source: LabelSource;
  assessment: Assessment;
} & (
  | {
      sharedStatus?: undefined;
      busy: boolean;
      error: string | null;
      onEditProfile: () => void;
      onEditLabel: (label: Label) => Promise<boolean>;
      onScan: () => void;
      /** 못 읽은 부분을 한 장 더 찍어 지금 결과와 합친다. */
      onAddPhoto: () => void;
    }
  // 공유받은 결과는 보기만 한다. sharedStatus는 보낸 사람이 본 판정이다.
  | { sharedStatus: Status }
);

export function ResultScreen(props: Props) {
  const { profile, label, source, assessment } = props;
  const own = props.sharedStatus === undefined ? props : null;
  const [editing, setEditing] = useState(false);
  const values = useRef<HTMLElement>(null);
  const missing = own && source !== 'sample' ? missingParts(label) : [];
  const questions = vetQuestions(assessment);
  const unchecked = isUnchecked(profile);
  const tone = verdictTone(assessment.status, unchecked);
  // 확인 필요로 보여 줄 때는 다른 판정과 같은 크기로 적는다.
  const mild = assessment.status === 'green' && !unchecked;
  const known = profile.breed !== null || profile.age !== null;
  const dog = [profile.breed?.name ?? '견종 모름', profile.age === null ? '나이 모름' : `${profile.age}세`].join(' · ');

  const shareable = { label, assessment, profile };
  const about = (
    <>
      <p className="text-[17px] font-bold">{own ? dog : '공유받은 결과'}</p>
      <p className="mt-1 text-[15px] leading-relaxed text-muted">{own ? '' : '판정 조건: '}{summarizeProfile(profile) || (own && unchecked ? (known ? '알레르기·질환 정보 미확인' : '알레르기와 질환을 아직 넣지 않았어요') : '등록한 질환이나 알레르기 없음')}</p>
      {!own && <p className="mt-1 text-[14px] leading-relaxed text-faint">보낸 분이 등록한 조건으로 판독한 결과예요. 내 반려견의 정보로 다시 확인할 수 있습니다.</p>}
    </>
  );

  return (
    <main className="pb-14">
      <section className="border-b border-line pb-5">
        {own ? (
          <ResultActions {...shareable} edit={{ name: '반려견 정보 수정', onClick: own.onEditProfile }}>{about}</ResultActions>
        ) : about}
      </section>

      {!own && props.sharedStatus !== assessment.status && (
        <p role="status" className="mt-5 rounded-lg bg-warn-soft px-4 py-3 text-[15px] leading-relaxed text-warn-text">
          공유한 뒤 판독 기준이 바뀌어 지금 기준으로 다시 판정했습니다. 공유할 때는 {verdictTone(props.sharedStatus!, unchecked).label}이었습니다.
        </p>
      )}

      {own && unchecked && (
        <section aria-labelledby="unchecked" className={`mt-5 p-5 ${notice}`}>
          <h2 id="unchecked" className="text-[17px] font-bold leading-snug">알레르기와 질환은 확인하지 않은 결과예요</h2>
          <p className="mt-1.5 text-[15px] leading-relaxed text-body">{known ? '건강 정보를 추가하면 사진을 다시 찍지 않고 재판독할 수 있어요.' : '우리 아이 정보를 넣으면 사진을 다시 찍지 않고 이 제품을 다시 판정해요.'}</p>
          <button type="button" className={`${primary} mt-4`} onClick={own.onEditProfile}>우리 아이 정보 넣기</button>
        </section>
      )}

      <section aria-live="polite" className={`-mx-5 mt-5 px-5 py-8 min-[480px]:mx-0 min-[480px]:rounded-xl ${tone.soft}`}>
        <div className="flex items-center gap-6">
          <Signal status={assessment.status === 'green' && unchecked ? 'gray' : assessment.status} size={48} />
          <div>
            <h1 id="verdict" className={`text-balance break-keep font-bold leading-[1.15] tracking-[-0.02em] ${mild ? 'text-[30px]' : 'text-[38px]'} ${tone.text}`}>
              {tone.label}
            </h1>
            <p className="mt-3 text-[18px] font-semibold leading-snug text-accent-text">{label.productName ?? UNKNOWN_PRODUCT}</p>
          </div>
        </div>
        <p className="mt-6 text-[16px] leading-relaxed text-body">{assessment.summary ?? tone.summary}</p>
        {assessment.findings.length > 0 && (
          <ul className="mt-6 space-y-5">
            {assessment.findings.map((finding) => <Reason key={finding.ruleId + finding.title} finding={finding} />)}
          </ul>
        )}
      </section>

      {own && missing.length > 0 && (
        <Recovery
          missing={missing}
          onScan={own.onScan}
          onAddPhoto={own.onAddPhoto}
          onType={() => {
            setEditing(true);
            values.current?.scrollIntoView();
          }}
        />
      )}

      <section ref={values} className="mt-12 scroll-mt-4">
        <ResultActions {...shareable} edit={own && !editing ? { name: '성분 값 수정', onClick: () => setEditing(true) } : undefined}>
          <h2 className="text-[20px] font-bold">추출된 성분</h2>
        </ResultActions>
        {own?.error && <ErrorNote>{own.error}</ErrorNote>}
        {own && editing ? (
          <LabelEditor label={label} busy={own.busy} onSave={own.onEditLabel} onClose={() => setEditing(false)} />
        ) : (
          <>
            <p className="mt-1 text-[15px] leading-relaxed text-muted">{SOURCE_NOTE[source]}</p>
            <LabelTable label={label} />
            <Ingredients label={label} findings={assessment.findings} editable={own !== null} />
          </>
        )}
      </section>

      {own && missing.length === 0 && assessment.status !== 'green' && (
        questions.length > 0 ? <VetQuestions questions={questions} /> : <Recommended label={label} profile={profile} unchecked={unchecked} />
      )}

      {own ? (
        <button type="button" className={`${primary} mt-14`} onClick={own.onScan}>다른 제품 스캔하기</button>
      ) : (
        <Link href="/" className={`${primary} mt-14 flex items-center justify-center`}>내 반려견 간식 확인하기</Link>
      )}

      <section aria-labelledby="vet-notice" className={`mt-5 p-5 ${notice}`}>
        <h2 id="vet-notice" className="text-[17px] font-bold">{VET_NOTICE.title}</h2>
        <p className="mt-1.5 text-[15px] leading-relaxed text-body">{VET_NOTICE.body}</p>
      </section>

      <Sources />
    </main>
  );
}
