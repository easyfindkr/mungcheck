'use client';

import { Fragment, useState } from 'react';
import { diseaseGuide, type DiseaseQuestion } from '@/lib/disease-guide';
import { CONDITIONS } from '@/lib/profile';
import type { DogProfile } from '@/lib/saved-profile';
import { card, focus, textButton } from './ui';

type Answer = 'yes' | 'no' | 'unsure';
const ANSWERS: [Answer, string][] = [['yes', '있어요'], ['no', '없어요'], ['unsure', '모르겠어요']];
/** 처음부터 모두 보여 주면 길어서 앞의 것만 묻는다. */
const FIRST = 3;

/** 견종과 나이에 맞춰 진단받은 질환을 묻는다. "있어요"라고 답한 질환만 판정에 쓴다. */
export function DiseaseQuestions({ profile, onAnswer }: { profile: DogProfile; onAnswer: (id: DiseaseQuestion['id'], answer: Answer) => void }) {
  const [all, setAll] = useState(false);
  const { breed, age } = profile;
  const guide = diseaseGuide(breed?.id ?? null, age);
  if (!guide) {
    // 견종만 골라서는 자료가 없는 경우가 있다.
    return breed && age === null ? <p className="mt-8 text-[15px] leading-relaxed text-faint">나이를 고르면 그 나이대에 많은 질환을 알려 드려요.</p> : null;
  }
  const answerOf = (id: DiseaseQuestion['id']): Answer | undefined => (profile.conditions.includes(id) ? 'yes' : profile.answers[id]);
  const shown = all ? guide.questions : guide.questions.slice(0, FIRST);
  const hidden = guide.questions.length - shown.length;
  const unsure = guide.questions.filter(({ id }) => answerOf(id) === 'unsure');
  const dog = [age !== null && `${age}세`, breed?.name].filter(Boolean).join(' ');

  return (
    <div id="disease-guide" className={`mt-8 scroll-mt-4 p-5 ${card}`}>
      <h3 className="text-[17px] font-bold leading-snug">{dog}, 이런 질환을 진단받은 적이 있나요?</h3>
      <p className="mt-1.5 text-[14px] leading-relaxed text-muted">&lsquo;있어요&rsquo;를 고른 질환만 판정에 씁니다. 견종과 나이만으로는 결과가 바뀌지 않아요.</p>
      <ul className="mt-2 divide-y divide-line">
        {shown.map(({ id, diseases, reasons }) => (
          <li key={id} className="py-4">
            <p id={`ask-${id}`} className="text-[16px] font-bold">{CONDITIONS[id]}</p>
            <p className="mt-0.5 text-[14px] leading-relaxed text-muted">
              {diseases.some((name) => name !== CONDITIONS[id]) && <>{diseases.join(', ')}<br /></>}
              {reasons.join(' · ')}
            </p>
            <div role="group" aria-labelledby={`ask-${id}`} className="mt-3 grid grid-cols-3 gap-2">
              {ANSWERS.map(([answer, name]) => (
                <button
                  key={answer}
                  type="button"
                  aria-pressed={answerOf(id) === answer}
                  onClick={() => onAnswer(id, answer)}
                  className={`min-h-11 rounded-lg border text-[15px] font-medium transition-colors ${focus} ${answerOf(id) === answer ? 'border-accent-text bg-accent-text text-white' : 'border-input bg-white text-body hover:border-accent'}`}
                >
                  {name}
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {hidden > 0 && <button type="button" className={`${textButton} w-full`} onClick={() => setAll(true)}>{hidden}가지 더 보기</button>}
      {guide.foodAllergy && <p className="border-t border-line py-3 text-[14px] leading-relaxed text-body">식이 알레르기도 주의할 질환이에요. 확인했거나 의심되는 원료가 있으면 위의 알레르기에서 골라 주세요.</p>}
      {unsure.length > 0 && (
        <div role="status" className="mt-2 rounded-lg bg-photo px-4 py-3 text-[15px] leading-relaxed">
          <p className="font-bold">검진 때 수의사에게 물어보세요</p>
          <p className="mt-1">{unsure.map(({ id }) => CONDITIONS[id]).join(', ')} 검사를 받아 보는 것이 좋을까요?</p>
        </div>
      )}
      {guide.others.length > 0 && (
        <details className="mt-1 text-[14px] leading-relaxed text-body">
          <summary className={`inline-flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-4 ${focus}`}>그 밖에 꼽히는 질환</summary>
          <p className="pb-2">{guide.others.join(', ')}</p>
        </details>
      )}
    </div>
  );
}

/** 질환 질문의 안내와 출처. 질문 카드 밖에 있어 무엇에 대한 말인지 함께 적는다. */
export function DiseaseSources({ breed, age }: Pick<DogProfile, 'breed' | 'age'>) {
  const [open, setOpen] = useState(false);
  const guide = diseaseGuide(breed?.id ?? null, age);
  if (!guide) return null;

  return (
    <div className="mt-2 text-[14px] leading-relaxed text-faint">
      <p>
        아래에서 묻는 것은 견종과 나이에 따라 살펴볼 질환이에요. 진단은 수의사에게 받으세요.{' '}
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className={`-my-3 rounded px-1 py-3 ${focus}`}>출처</button>
      </p>
      {open && (
        <p className="pb-2 pt-1.5">
          출처:{' '}
          {guide.sources.map(({ name, url }, i) => (
            <Fragment key={name}>
              {i > 0 && ', '}
              {url ? <a href={url} target="_blank" rel="noreferrer" title="원문 보기" className={`-mb-4 inline-block rounded pb-4 ${focus}`}>{name}</a> : name}
            </Fragment>
          ))}
        </p>
      )}
    </div>
  );
}
