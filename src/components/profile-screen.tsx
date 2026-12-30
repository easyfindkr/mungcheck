'use client';

import type { ReactNode } from 'react';
import type { Breed } from '@/lib/breeds';
import { ALLERGENS, CONDITIONS } from '@/lib/profile';
import { MAX_AGE, type DogProfile } from '@/lib/saved-profile';
import { BreedField } from './breed-field';
import { Chip, ErrorNote, inputBox, PageTitle, primary, secondary } from './ui';

const entries = <K extends string>(options: Record<K, string>) => Object.entries(options) as [K, string][];
const without = <T,>(items: T[], item: T) => items.filter((i) => i !== item);
const toggle = <T,>(items: T[], item: T) => (items.includes(item) ? without(items, item) : [...items, item]);

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="mt-10 border-t border-line pt-8">
      <h2 className="text-[19px] font-bold">{title}</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-faint">{description}</p>
      <div className="mt-5 flex flex-wrap gap-2">{children}</div>
    </section>
  );
}

type Props = {
  breeds: Breed[];
  profile: DogProfile;
  watch: { name: string; on: boolean }[];
  onChange: (profile: DogProfile) => void;
  error: string | null;
  onScan: () => void;
  /** 읽어 둔 성분표가 있을 때만 있다. */
  onReassess: (() => void) | null;
  busy: boolean;
};

export function ProfileScreen({ breeds, profile, watch, onChange, error, onScan, onReassess, busy }: Props) {
  const { breed, age, conditions, allergies, suspectedAllergies } = profile;
  const update = (change: Partial<DogProfile>) => onChange({ ...profile, ...change });
  return (
    <main className="pb-12">
      <PageTitle description="진단받은 질환과 알레르기에 맞춰 성분표를 살펴봅니다.">
        어떤 아이가
        <br />
        먹을 간식인가요?
      </PageTitle>

      <div className="mt-10 grid grid-cols-[minmax(0,1fr)_116px] gap-3">
        <div>
          <label className="text-[15px] font-semibold" htmlFor="breed">견종</label>
          <BreedField breeds={breeds} value={breed} onChange={(next) => update({ breed: next, watch: {} })} />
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

      <Section title="진단받은 질환" description="수의사에게 진단받은 것만 눌러 주세요. 신장질환, 췌장염, 심장질환 외에는 아직 판정 기준이 없어 확인 필요로 알려 드립니다.">
        {entries(CONDITIONS).map(([id, name]) => (
          <Chip key={id} on={conditions.includes(id)} onClick={() => update({ conditions: toggle(conditions, id) })}>{name}</Chip>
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

      <Section title="확인된 알레르기" description="검사나 진료로 확인된 원료입니다. 들어 있으면 급여 주의로 알려 드립니다.">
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

      <Section title="흔히 살피는 항목" description="견종과 나이에 따라 미리 골라 두었습니다. 눌러서 더하거나 뺄 수 있습니다. 진단이 아니므로 판정에는 쓰지 않고 결과 화면에 메모로만 보여 드립니다.">
        {watch.map(({ name, on }) => (
          <Chip key={name} on={on} onClick={() => update({ watch: { ...profile.watch, [name]: !on } })}>{name}</Chip>
        ))}
      </Section>

      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="mt-12 flex flex-col gap-2.5">
        <button type="button" className={primary} onClick={onScan}>성분표 스캔 시작하기</button>
        {onReassess && (
          <button type="button" className={secondary} onClick={onReassess} disabled={busy}>방금 읽은 성분표로 결과 보기</button>
        )}
      </div>
      <p className="mt-4 text-[14px] leading-relaxed text-faint">입력한 정보는 지금 쓰는 브라우저에만 저장됩니다.</p>
    </main>
  );
}
