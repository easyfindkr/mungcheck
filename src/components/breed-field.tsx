'use client';

import { useId, useState, type KeyboardEvent } from 'react';
import type { Breed } from '@/lib/breeds';
import type { DogProfile } from '@/lib/saved-profile';
import { inputBox } from './ui';

type Option = { id: string | null; name: string };

/** 100종이 넘는 견종에서 이름으로 찾아 고르는 입력칸 */
export function BreedField({ breeds, value, onChange }: { breeds: Breed[]; value: DogProfile['breed']; onChange: (breed: DogProfile['breed']) => void }) {
  const listId = useId();
  // null이면 목록이 닫힌 상태다.
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(0);

  const q = (query ?? '').trim().toLowerCase();
  const options: Option[] = [
    ...(q ? [] : [{ id: null, name: '모름 또는 믹스견' }]),
    ...breeds.filter((b) => b.name_ko.toLowerCase().includes(q) || b.name_en.toLowerCase().includes(q)).map((b) => ({ id: b.id, name: b.name_ko })),
  ];
  const open = query !== null;

  const move = (index: number) => {
    setActive(index);
    document.getElementById(`${listId}-${index}`)?.scrollIntoView({ block: 'nearest' });
  };
  const choose = (option: Option) => {
    onChange(option.id === null ? null : { id: option.id, name: option.name });
    setQuery(null);
  };
  const start = () => {
    if (open) return;
    setQuery('');
    setActive(0);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    // 한글을 조합하는 중에 누른 키는 글자 입력이다.
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') setQuery(null);
    else if (e.key === 'Enter' && open) {
      e.preventDefault();
      if (options[active]) choose(options[active]);
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!open) start();
      else if (options.length > 0) move((active + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length);
    }
  };

  return (
    <div className="relative">
      <input
        id="breed"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && options[active] ? `${listId}-${active}` : undefined}
        autoComplete="off"
        placeholder={open ? (value?.name ?? '이름으로 찾기') : '모름'}
        value={query ?? value?.name ?? ''}
        onFocus={start}
        onClick={start}
        onBlur={() => setQuery(null)}
        onChange={(e) => {
          setQuery(e.target.value);
          setActive(0);
        }}
        onKeyDown={onKeyDown}
        className={`${inputBox} mt-2 h-14 select-arrow truncate px-4 pr-10 text-[17px] font-medium`}
      />
      {open && (
        <ul id={listId} role="listbox" aria-label="견종" className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-y-auto rounded-lg border border-line-strong bg-white py-1 font-normal shadow-lg">
          {options.map((option, i) => (
            <li
              key={option.id ?? 'unknown'}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={option.id === (value?.id ?? null)}
              // 입력칸의 blur가 먼저 일어나 목록이 닫히지 않게 한다.
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(option)}
              className={`flex min-h-11 cursor-pointer items-center px-4 text-[16px] ${i === active ? 'bg-photo' : ''}`}
            >
              {option.name}
            </li>
          ))}
          {options.length === 0 && <li className="px-4 py-3 text-[15px] text-faint">찾는 견종이 없습니다.</li>}
        </ul>
      )}
    </div>
  );
}
