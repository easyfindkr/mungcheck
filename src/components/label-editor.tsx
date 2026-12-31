'use client';

import { useState, type FormEvent } from 'react';
import { NUTRIENT_NAMES, type Label, type NutrientId } from '@/lib/label';
import { applyDraft, editBasis, toDraft } from '@/lib/label-edit';
import { card, inputBox, primary, secondary } from './ui';

const SUFFIX = { min: ' 이상', max: ' 이하', exact: '', unknown: '' };

/** onSave는 다시 판정하는 데 성공하면 true를 돌려준다. */
export function LabelEditor({ label, busy, onSave, onClose }: { label: Label; busy: boolean; onSave: (label: Label) => Promise<boolean>; onClose: () => void }) {
  const [draft, setDraft] = useState(() => toDraft(label));
  const [invalid, setInvalid] = useState<NutrientId[]>([]);
  const analysisWasComplete = label.analysisVisibility === 'complete';
  const wasComplete = label.ingredientsVisibility === 'complete';

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const result = applyDraft(label, draft);
    if (!result.ok) {
      setInvalid(result.invalid);
      if (result.invalid[0]) document.getElementById(`edit-${result.invalid[0]}`)?.focus();
      return;
    }
    setInvalid([]);
    if (await onSave(result.label)) onClose();
  };

  return (
    <form onSubmit={save} noValidate className={`mt-4 p-5 ${card}`}>
      <p className="text-[15px] leading-relaxed text-muted">포장에 적힌 대로 고치면 판정도 다시 합니다. 표기가 없으면 비워 두세요.</p>

      <label htmlFor="edit-name" className="mt-4 block text-[14px] font-medium">제품명</label>
      <input
        id="edit-name"
        maxLength={100}
        value={draft.productName}
        onChange={(e) => setDraft({ ...draft, productName: e.target.value })}
        className={`${inputBox} mt-1 h-11 px-3 text-[16px]`}
      />

      <div className="mt-3 grid grid-cols-2 gap-3">
        {label.nutrients.map((n) => {
          const { unit, qualifier } = editBasis(n);
          const wrong = invalid.includes(n.id);
          return (
            <div key={n.id}>
              <label htmlFor={`edit-${n.id}`} className="text-[14px] font-medium">
                {NUTRIENT_NAMES[n.id]} <span className="font-normal text-faint">{unit}{SUFFIX[qualifier]}</span>
              </label>
              <input
                id={`edit-${n.id}`}
                inputMode="decimal"
                autoComplete="off"
                aria-invalid={wrong}
                aria-describedby={wrong ? 'edit-invalid' : undefined}
                value={draft.nutrients[n.id]}
                onChange={(e) => setDraft({ ...draft, nutrients: { ...draft.nutrients, [n.id]: e.target.value } })}
                className={`${inputBox} mt-1 h-11 px-3 text-[16px] ${wrong ? '!border-stop' : ''}`}
              />
            </div>
          );
        })}
      </div>

      {!analysisWasComplete && (
        <label className="mt-2 flex min-h-11 items-center gap-3 text-[15px]">
          <input
            type="checkbox"
            checked={draft.analysisComplete}
            onChange={(e) => setDraft({ ...draft, analysisComplete: e.target.checked })}
            className="size-5 shrink-0 accent-accent"
          />
          비워 둔 항목은 포장에도 없습니다
        </label>
      )}

      <label htmlFor="edit-ingredients" className="mt-3 block text-[14px] font-medium">원재료 (쉼표로 구분)</label>
      <textarea
        id="edit-ingredients"
        rows={4}
        value={draft.ingredients}
        onChange={(e) => setDraft({ ...draft, ingredients: e.target.value })}
        className={`${inputBox} mt-1 px-3 py-2 text-[16px] leading-relaxed`}
      />
      {label.uncertainIngredients && (
        <p className="mt-1 text-[14px] leading-relaxed text-muted">확실하지 않은 표기: {label.uncertainIngredients.join(', ')}. 포장에 있으면 위에 적어 주세요.</p>
      )}
      {!wasComplete && (
        <label className="mt-1 flex min-h-11 items-center gap-3 text-[15px]">
          <input
            type="checkbox"
            checked={draft.ingredientsComplete}
            onChange={(e) => setDraft({ ...draft, ingredientsComplete: e.target.checked })}
            className="size-5 shrink-0 accent-accent"
          />
          포장의 원재료를 끝까지 적었습니다
        </label>
      )}

      {invalid.length > 0 && (
        <p id="edit-invalid" role="alert" className="mt-3 text-[15px] leading-relaxed text-stop-text">
          {invalid.map((id) => NUTRIENT_NAMES[id]).join(', ')} 값을 확인해 주세요. 숫자만 적고, %는 100을 넘을 수 없습니다.
        </p>
      )}
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button type="button" className={secondary} onClick={onClose}>취소</button>
        <button type="submit" disabled={busy} className={`${primary} !min-h-12 !px-2 !text-[15px]`}>다시 판정하기</button>
      </div>
    </form>
  );
}
