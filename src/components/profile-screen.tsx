'use client';

import type { ReactNode } from 'react';
import type { Breed } from '@/lib/breeds';
import { ALLERGENS, CONDITIONS, type ConditionId } from '@/lib/profile';
import { isUnchecked, MAX_AGE, type DogProfile } from '@/lib/saved-profile';
import { BreedField } from './breed-field';
import { DiseaseQuestions, DiseaseSources } from './disease-questions';
import { Chip, ErrorNote, inputBox, PageTitle, primary, secondary } from './ui';

const entries = <K extends string>(options: Record<K, string>) => Object.entries(options) as [K, string][];
const without = <T,>(items: T[], item: T) => items.filter((i) => i !== item);
const toggle = <T,>(items: T[], item: T) => (items.includes(item) ? without(items, item) : [...items, item]);

function Section({ title, description, children, first }: { title: string; description: string; children: ReactNode; first?: boolean }) {
  return (
    <section className={first ? 'mt-8' : 'mt-10 border-t border-line pt-8'}>
      <h2 className="text-[19px] font-bold">{title}</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-faint">{description}</p>
      <div className="mt-5 flex flex-wrap gap-2">{children}</div>
    </section>
  );
}

type Props = {
  breeds: Breed[];
  profile: DogProfile;
  onChange: (profile: DogProfile) => void;
  error: string | null;
  onScan: () => void;
  /** 읽어 둔 성분표가 있을 때만 있다. */
  onReassess: (() => void) | null;
  busy: boolean;
};

export function ProfileScreen({ breeds, profile, onChange, error, onScan, onReassess, busy }: Props) {
  const { breed, age, conditions, allergies, suspectedAllergies, noneKnown } = profile;
  // 알레르기나 질환을 하나라도 고르면 "없어요"를 끈다.
  const update = (change: Partial<DogProfile>) => {
    const next = { ...profile, ...change };
    onChange({ ...next, noneKnown: next.noneKnown && isUnchecked({ ...next, noneKnown: false }) });
  };
  const setConditions = (next: ConditionId[]) =>
    update({ conditions: next, answers: Object.fromEntries(Object.entries(profile.answers).filter(([id]) => !next.includes(id as ConditionId))) });
  const answer = (id: ConditionId, value: 'yes' | 'no' | 'unsure') => {
    if (value === 'yes') return setConditions(conditions.includes(id) ? conditions : [...conditions, id]);
    update({ conditions: without(conditions, id), answers: { ...profile.answers, [id]: value } });
  };
  return (
    <main className="pb-12">
      <PageTitle description="알레르기와 진단받은 질환에 맞춰 성분표를 살펴봅니다. 몰라도 바로 스캔할 수 있어요.">
        어떤 아이가
        <br />
        먹을 간식인가요?
      </PageTitle>

      <div className="mt-8">
        <Chip on={noneKnown} onClick={() => onChange(noneKnown ? { ...profile, noneKnown: false } : { ...profile, noneKnown: true, conditions: [], otherConditionText: '', allergies: [], suspectedAllergies: [] })}>
          알레르기도, 진단받은 질환도 없어요
        </Chip>
      </div>

      <Section first title="확인된 알레르기" description="검사나 진료로 확인된 원료입니다. 들어 있으면 급여 주의로 알려 드립니다.">
        {entries(ALLERGENS).map(([id, name]) => (
          <Chip
            key={id}
            on={allergies.includes(id)}
            onClick={() => update({ allergies: toggle(allergies, id), suspectedAllergies: without(suspectedAllergies, id) })}
          >
            {name}
          </Chip>
        ))}
      </Section>

      <Section title="의심되는 알레르기" description="먹고 나서 불편해 보였지만 확인하지 않은 원료입니다. 들어 있으면 주의로 알려 드립니다.">
        {entries(ALLERGENS).map(([id, name]) => (
          <Chip
            key={id}
            on={suspectedAllergies.includes(id)}
            onClick={() => update({ suspectedAllergies: toggle(suspectedAllergies, id), allergies: without(allergies, id) })}
          >
            {name}
          </Chip>
        ))}
      </Section>

      <Section title="진단받은 질환" description="수의사에게 진단받은 것만 눌러 주세요. 신장질환, 췌장염, 심장질환 외에는 아직 판정 기준이 없어 확인 필요로 알려 드립니다.">
        {entries(CONDITIONS).map(([id, name]) => (
          <Chip key={id} on={conditions.includes(id)} onClick={() => setConditions(toggle(conditions, id))}>{name}</Chip>
        ))}
        <div className="mt-3 w-full">
          <label htmlFor="other-condition" className="text-[15px] font-semibold">목록에 없는 질환</label>
          <input
            id="other-condition"
            value={profile.otherConditionText}
            onChange={(e) => update({ otherConditionText: e.target.value })}
            placeholder="예: 뇌전증, 치주염"
            className={`${inputBox} mt-2 h-14 px-4 text-[17px]`}
          />
          <p className="mt-2 text-[14px] text-faint">여러 개는 쉼표로 나눠 적어 주세요.</p>
        </div>
      </Section>

      <section className="mt-10 border-t border-line pt-8">
        <label htmlFor="avoid" className="text-[19px] font-bold">피하고 싶은 원료</label>
        <p id="avoid-help" className="mt-1.5 text-[15px] text-faint">여러 개는 쉼표로 나눠 적어 주세요.</p>
        <input
          id="avoid"
          aria-describedby="avoid-help"
          value={profile.avoidText}
          onChange={(e) => update({ avoidText: e.target.value })}
          placeholder="예: 글리세린, 연어"
          className={`${inputBox} mt-5 h-14 px-4 text-[17px]`}
        />
      </section>

      <section className="mt-10 border-t border-line pt-8">
        <h2 className="text-[19px] font-bold">견종과 나이 <span className="text-[15px] font-medium text-faint">선택</span></h2>
        <p className="mt-1.5 text-[15px] leading-relaxed text-faint">넣으면 살펴볼 질환을 알려 드려요.</p>
        <div className="mt-5 grid grid-cols-[minmax(0,1fr)_116px] gap-3">
          <div>
            <label className="text-[15px] font-semibold" htmlFor="breed">견종</label>
            <BreedField breeds={breeds} value={breed} onChange={(next) => update({ breed: next })} />
          </div>
          <div>
            <label className="text-[15px] font-semibold" htmlFor="age">나이</label>
            <select
              id="age"
              value={age ?? ''}
              onChange={(e) => update({ age: e.target.value ? Number(e.target.value) : null })}
              className={`${inputBox} mt-2 h-14 select-arrow px-4 pr-10 text-[17px] font-medium`}
            >
              <option value="">모름</option>
              {Array.from({ length: MAX_AGE }, (_, i) => i + 1).map((n) => (
                <option key={n} value={n}>{n}세</option>
              ))}
            </select>
          </div>
        </div>
        <DiseaseQuestions key={`${breed?.id}-${age}`} profile={profile} onAnswer={answer} />
        <p className="mt-4 text-[14px] leading-relaxed text-faint">입력한 정보는 지금 쓰는 브라우저에만 저장됩니다.</p>
        <DiseaseSources breed={breed} age={age} />
      </section>

      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="mt-12 flex flex-col gap-2.5">
        {onReassess && (
          <button type="button" className={primary} onClick={onReassess} disabled={busy}>방금 읽은 제품 다시 판정하기</button>
        )}
        <button type="button" className={onReassess ? secondary : primary} onClick={onScan}>성분표 스캔 시작하기</button>
      </div>
    </main>
  );
}
