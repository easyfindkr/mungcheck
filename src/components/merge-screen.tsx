'use client';

import { useState } from 'react';
import { formatNutrient, NUTRIENT_NAMES, type Label } from '@/lib/label';
import { compareLabels, mergeLabels, type MergeChoices } from '@/lib/label-merge';
import { UNKNOWN_PRODUCT } from '@/lib/messages';
import { card, ErrorNote, PageTitle, primary, secondary, textButton } from './ui';

type Option<T extends string> = { value: T; text: string };

function Choice<T extends string>({ name, legend, options, value, onChange }: { name: string; legend: string; options: Option<T>[]; value: T | undefined; onChange: (value: T) => void }) {
  return (
    <fieldset className="border-t border-line pt-4 first:border-0 first:pt-0">
      <legend className="float-left w-full text-[16px] font-semibold">{legend}</legend>
      <div className="clear-both pt-1">
        {options.map((option) => (
          <label key={option.value} className="flex min-h-11 items-center gap-3 text-[15px]">
            <input type="radio" name={name} checked={value === option.value} onChange={() => onChange(option.value)} className="size-5 shrink-0 accent-accent" />
            {option.text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type Props = {
  first: Label;
  second: Label;
  busy: boolean;
  error: string | null;
  onMerge: (label: Label) => void;
  /** 다른 제품이면 합치지 않고 새 사진의 결과만 본다. */
  onUseSecond: () => void;
  onRetake: () => void;
  onBack: () => void;
};

export function MergeScreen({ first, second, busy, error, onMerge, onUseSecond, onRetake, onBack }: Props) {
  const { nameDiffers, extras, conflicts, added, complete } = compareLabels(first, second);
  const [choices, setChoices] = useState<MergeChoices>({ name: 'first', nutrients: {}, dropped: [], ingredientsComplete: false });
  const [unanswered, setUnanswered] = useState(false);
  const result = mergeLabels(first, second, choices);

  const merge = () => {
    if (conflicts.some(({ id }) => !choices.nutrients[id])) setUnanswered(true);
    else onMerge(result);
  };

  return (
    <main className="pb-12">
      <PageTitle description="다른 제품의 성분이 섞이면 판정이 틀립니다. 두 사진이 같은 제품인지 확인해 주세요.">
        같은 제품의
        <br />
        사진인가요?
      </PageTitle>
      {error && <ErrorNote>{error}</ErrorNote>}

      <dl className={`mt-8 divide-y divide-line px-5 text-[15px] ${card}`}>
        {([['앞의 결과', first], ['새 사진', second]] as const).map(([title, label]) => (
          <div key={title} className="flex justify-between gap-4 py-3.5">
            <dt className="shrink-0 text-muted">{title}</dt>
            <dd className={`text-right ${label.productName ? 'font-semibold' : 'text-faint'}`}>{label.productName ?? UNKNOWN_PRODUCT}</dd>
          </div>
        ))}
      </dl>
      {nameDiffers && (
        <p role="status" className="mt-3 rounded-lg bg-warn-soft px-4 py-3 text-[15px] leading-relaxed text-warn-text">두 사진에서 읽은 제품명이 다릅니다. 다른 제품이면 합치지 마세요.</p>
      )}

      {(nameDiffers || conflicts.length > 0) && (
        <section className="mt-10">
          <h2 className="text-[19px] font-bold">포장에 적힌 것을 골라 주세요</h2>
          <div className={`mt-4 space-y-4 p-5 ${card}`}>
            {nameDiffers && (
              <Choice
                name="merge-name"
                legend="제품명"
                options={[{ value: 'first', text: first.productName! }, { value: 'second', text: second.productName! }]}
                value={choices.name}
                onChange={(name) => setChoices({ ...choices, name })}
              />
            )}
            {conflicts.map(({ id, first: a, second: b }) => (
              <Choice
                key={id}
                name={`merge-${id}`}
                legend={NUTRIENT_NAMES[id]}
                options={[{ value: 'first', text: formatNutrient(a) }, { value: 'second', text: formatNutrient(b) }, { value: 'neither', text: '둘 다 아니거나 모르겠습니다' }]}
                value={choices.nutrients[id]}
                onChange={(pick) => setChoices({ ...choices, nutrients: { ...choices.nutrients, [id]: pick } })}
              />
            ))}
          </div>
        </section>
      )}

      <section className="mt-10">
        <h2 className="text-[19px] font-bold">합친 원재료</h2>
        <p className="mt-3 text-[16px] leading-[1.8]">{result.ingredients.join(', ') || '읽은 원재료가 없습니다.'}</p>
        {extras.length > 0 && (
          <fieldset className={`mt-4 p-5 ${card}`}>
            <legend className="float-left w-full text-[15px] font-semibold leading-relaxed">한 사진에서만 읽은 원재료입니다. 포장에 없는 것은 체크를 풀어 주세요.</legend>
            <div className="clear-both pt-1">
              {extras.map((name) => (
                <label key={name} className="flex min-h-11 items-center gap-3 text-[15px]">
                  <input
                    type="checkbox"
                    checked={!choices.dropped.includes(name)}
                    onChange={(e) => setChoices({ ...choices, dropped: e.target.checked ? choices.dropped.filter((v) => v !== name) : [...choices.dropped, name] })}
                    className="size-5 shrink-0 accent-accent"
                  />
                  {name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        {!complete && result.ingredients.length > 0 && (
          <label className="mt-3 flex min-h-11 items-center gap-3 text-[15px]">
            <input
              type="checkbox"
              checked={choices.ingredientsComplete}
              onChange={(e) => setChoices({ ...choices, ingredientsComplete: e.target.checked })}
              className="size-5 shrink-0 accent-accent"
            />
            포장의 원재료가 위에 모두 있습니다
          </label>
        )}
        {added.length > 0 && (
          <p className="mt-4 text-[15px] leading-relaxed text-body">
            <b className="text-ink">새로 읽은 수치</b> {added.map((n) => `${NUTRIENT_NAMES[n.id]} ${formatNutrient(n)}`).join(', ')}
          </p>
        )}
      </section>

      {unanswered && <ErrorNote>값이 다른 항목을 먼저 골라 주세요.</ErrorNote>}
      <button type="button" disabled={busy} className={`${primary} mt-8`} onClick={merge}>같은 제품이에요, 합치기</button>
      <button type="button" disabled={busy} className={`${secondary} mt-2.5 w-full`} onClick={onUseSecond}>다른 제품이에요, 새 사진만 보기</button>
      <div className="mt-3 flex justify-center gap-8">
        <button type="button" className={textButton} onClick={onRetake}>다시 찍기</button>
        <button type="button" className={textButton} onClick={onBack}>앞의 결과로 돌아가기</button>
      </div>
    </main>
  );
}
