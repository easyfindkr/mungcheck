'use client';

import { Fragment, useState } from 'react';
import { formatNutrient, NUTRIENT_NAMES, type Label, type NutrientId } from '@/lib/label';
import { describeConversion } from '@/lib/nutrient-conversion';
import { ALLERGENS, CONDITIONS } from '@/lib/profile';
import type { Assessment, Finding } from '@/lib/rule-engine';
import { toPetProfile, type DogProfile } from '@/lib/saved-profile';
import { LabelEditor } from './label-editor';
import { card, ErrorNote, primary, Signal, textButton, TONE } from './ui';

// 수의사와 협의한 뒤 다음 버전에서 문구를 바꾼다.
const VET_NOTICE = {
  title: '먹이기 전에 수의사에게 확인하세요',
  body: '이 결과는 성분표에 표시된 정보를 정리한 참고 자료이며 진단이나 처방이 아닙니다. 질환이나 알레르기가 있거나 약을 먹고 있다면 꼭 수의사와 상의해 주세요.',
};

export type LabelSource = 'photo' | 'sample' | 'edited';
const SOURCE_NOTE: Record<LabelSource, string> = {
  photo: '사진에서 읽은 값입니다. 포장과 같은지 한 번 확인해 주세요.',
  sample: '화면을 시험하기 위한 가상 제품입니다.',
  edited: '보호자가 고친 값이 들어 있습니다.',
};

// 표기가 없어도 늘 보여 주는 항목
const KEY_NUTRIENTS: NutrientId[] = ['protein', 'fat', 'sodium', 'phosphorus', 'moisture', 'calories'];

function summarize(profile: DogProfile): string {
  const { avoidIngredients } = toPetProfile(profile);
  return [
    ...profile.conditions.map((id) => CONDITIONS[id]),
    ...profile.allergies.map((id) => `${ALLERGENS[id]} 알레르기`),
    ...profile.suspectedAllergies.map((id) => `${ALLERGENS[id]} 알레르기 의심`),
    ...avoidIngredients.map((v) => `${v} 피함`),
  ].join(', ');
}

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
        {finding.reference && (
          <p>
            출처:{' '}
            <a href={finding.reference.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">{finding.reference.name}</a>
          </p>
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
    <table className="mt-3 w-full border-t-2 border-ink text-[15px]">
      <thead className="text-[14px] text-faint">
        <tr className="border-b border-line">
          <th scope="col" className="py-2.5 text-left font-medium">항목</th>
          <th scope="col" className="py-2.5 text-left font-medium">표기</th>
          <th scope="col" className="py-2.5 text-right font-medium">환산</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((n) => (
          <tr key={n.id} className="border-b border-line">
            <th scope="row" className="whitespace-nowrap py-3.5 pr-3 text-left font-semibold">{NUTRIENT_NAMES[n.id]}</th>
            <td className={`py-3.5 pr-3 tabular-nums ${n.state === 'declared' ? '' : 'text-faint'}`}>{formatNutrient(n)}</td>
            <td className="py-3.5 text-right tabular-nums text-faint">{describeConversion(label, n.id) ?? '-'}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Ingredients({ label, findings }: { label: Label; findings: Finding[] }) {
  // 판정 근거는 중요한 순서로 정렬되어 있으므로 처음 나온 것을 쓴다.
  const flags = new Map<string, Finding>();
  for (const finding of findings) {
    for (const name of finding.ingredients) if (!flags.has(name)) flags.set(name, finding);
  }
  return (
    <>
      <h3 className="mt-8 text-[17px] font-bold">원재료</h3>
      <p className="mt-3 text-[16px] leading-[2]">
        {label.ingredients.length === 0 && '읽은 원재료가 없습니다. 원재료명이 보이게 다시 찍거나 값 고치기에서 적어 주세요.'}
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

type Props = {
  profile: DogProfile;
  label: Label;
  source: LabelSource;
  assessment: Assessment;
  busy: boolean;
  error: string | null;
  onEditProfile: () => void;
  onEditLabel: (label: Label) => Promise<boolean>;
  onScan: () => void;
};

export function ResultScreen({ profile, label, source, assessment, busy, error, onEditProfile, onEditLabel, onScan }: Props) {
  const [editing, setEditing] = useState(false);
  const tone = TONE[assessment.status];
  const dog = [profile.breed?.name ?? '견종 모름', profile.age === null ? '나이 모름' : `${profile.age}세`].join(' · ');

  return (
    <main className="pb-14">
      <section className="flex items-start justify-between gap-4 border-b border-line pb-5">
        <div>
          <p className="text-[17px] font-bold">{dog}</p>
          <p className="mt-1 text-[15px] leading-relaxed text-muted">{summarize(profile) || '등록한 질환이나 알레르기 없음'}</p>
        </div>
        <button type="button" className={`${textButton} -mt-2.5`} onClick={onEditProfile}>수정</button>
      </section>

      <section aria-live="polite" className={`-mx-5 mt-5 px-5 py-8 min-[480px]:mx-0 min-[480px]:rounded-xl ${tone.soft}`}>
        <div className="flex items-center gap-6">
          <Signal status={assessment.status} size={48} />
          <div>
            <h1 id="verdict" className={`font-bold leading-[1.15] tracking-[-0.02em] ${assessment.status === 'green' ? 'text-[30px]' : 'text-[38px]'} ${tone.text}`}>
              {tone.label}
            </h1>
            <p className="mt-3 text-[18px] font-semibold leading-snug">{label.productName ?? '제품명을 읽지 못함'}</p>
          </div>
        </div>
        <p className="mt-6 text-[16px] leading-relaxed text-body">{tone.summary}</p>
        {assessment.findings.length > 0 && (
          <ul className="mt-6 space-y-5">
            {assessment.findings.map((finding) => <Reason key={finding.ruleId + finding.title} finding={finding} />)}
          </ul>
        )}
      </section>

      <section aria-labelledby="vet-notice" className="mt-5 rounded-xl border border-ink bg-white p-5">
        <h2 id="vet-notice" className="text-[17px] font-bold">{VET_NOTICE.title}</h2>
        <p className="mt-1.5 text-[15px] leading-relaxed text-body">{VET_NOTICE.body}</p>
      </section>

      <section className="mt-12">
        <div className="flex items-center justify-between">
          <h2 className="text-[20px] font-bold">추출된 성분</h2>
          {!editing && <button type="button" className={textButton} onClick={() => setEditing(true)}>값 고치기</button>}
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        {editing ? (
          <LabelEditor label={label} busy={busy} onSave={onEditLabel} onClose={() => setEditing(false)} />
        ) : (
          <>
            <p className="mt-1 text-[15px] leading-relaxed text-muted">{SOURCE_NOTE[source]}</p>
            <LabelTable label={label} />
            <Ingredients label={label} findings={assessment.findings} />
          </>
        )}
      </section>

      <button type="button" className={`${primary} mt-14`} onClick={onScan}>다른 제품 스캔하기</button>
      <p className="mt-8 border-t border-line pt-5 text-[14px] leading-relaxed text-faint">
        공개 자료를 바탕으로 한 판독 기준이며, 아직 수의학 검수를 받지 않았습니다.
      </p>
    </main>
  );
}
