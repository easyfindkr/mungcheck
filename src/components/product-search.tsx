'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { formatNutrient, NUTRIENT_NAMES, type Label } from '@/lib/label';
import type { Product } from '@/lib/product-cache';
import { ErrorNote, focus, inputBox, primary, secondary } from './ui';

const formatDate = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });

function ProductDetail({ product: { label, changed }, busy, onUse, onPhoto }: { product: Product; busy: boolean; onUse: () => void; onPhoto: () => void }) {
  const nutrients = label.nutrients.filter((n) => n.state === 'declared').map((n) => `${NUTRIENT_NAMES[n.id]} ${formatNutrient(n)}`);
  return (
    <div className="pb-5 text-[15px] leading-relaxed text-body">
      {changed && (
        <p className="mb-3 rounded-lg bg-warn-soft px-4 py-3 text-warn-text">이 이름의 제품이 최근 다른 성분으로 읽힌 적이 있습니다. 성분이 바뀌었을 수 있으니 꼼꼼히 비교해 주세요.</p>
      )}
      <p><b className="text-ink">원재료</b> {label.ingredients.join(', ')}</p>
      <p className="mt-2"><b className="text-ink">성분</b> {nutrients.join(', ') || '표기 없음'}</p>
      <p className="mt-4 font-semibold text-ink">가지고 있는 포장과 모두 같은가요?</p>
      <button type="button" disabled={busy} onClick={onUse} className={`${primary} mt-3`}>같아요, 판정하기</button>
      <button type="button" disabled={busy} onClick={onPhoto} className={`${secondary} mt-2.5 w-full`}>달라요, 사진 찍기</button>
    </div>
  );
}

/** 승인한 제품이 하나도 없으면 아무것도 보여 주지 않는다. */
export function ProductSearch({ busy, onUse, onPhoto }: { busy: boolean; onUse: (label: Label) => void; onPhoto: () => void }) {
  const [available, setAvailable] = useState(false);
  const [name, setName] = useState('');
  const [products, setProducts] = useState<Product[] | null>(null);
  const [opened, setOpened] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const search = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/products', { signal: controller.signal })
      .then((res) => res.json())
      .then((data) => setAvailable(data.available === true))
      .catch(() => {});
    return () => {
      controller.abort();
      search.current?.abort();
    };
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    search.current?.abort();
    const controller = new AbortController();
    search.current = controller;
    setError(null);
    setProducts(null);
    setOpened(null);
    try {
      const res = await fetch(`/api/products?name=${encodeURIComponent(name)}`, { signal: controller.signal });
      const data = await res.json();
      if (controller.signal.aborted) return;
      if (res.ok) setProducts(data.products);
      else setError(data.error);
    } catch {
      if (!controller.signal.aborted) setError('제품을 찾지 못했습니다. 인터넷 연결을 확인하고 다시 시도해 주세요.');
    }
  };

  if (!available) return null;
  return (
    <section className="mt-12">
      <h2 className="text-[19px] font-bold">제품 이름으로 찾기</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-muted">등록된 제품은 사진 없이 판정할 수 있어요. 현재 포장과 성분표가 같은지 확인해 주세요.</p>
      <form onSubmit={submit} className="mt-4 flex gap-2">
        <input value={name} onChange={(e) => setName(e.target.value)} aria-label="제품 이름" placeholder="예: 고구마 말랭이" enterKeyHint="search" className={`${inputBox} h-14 min-w-0 px-4 text-[17px]`} />
        <button type="submit" className={`${secondary} shrink-0 px-5`}>찾기</button>
      </form>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div aria-live="polite">
        {products?.length === 0 && <p className="mt-4 text-[15px] leading-relaxed text-body">아직 확인된 자료가 없습니다. 포장 뒷면을 찍어 주세요.</p>}
        {products && products.length > 0 && (
          <ul className="mt-4 divide-y divide-line border-y border-line">
            {products.map((product) => (
              <li key={product.id}>
                <button type="button" aria-expanded={opened === product.id} onClick={() => setOpened(opened === product.id ? null : product.id)} className={`min-h-[76px] w-full py-4 text-left ${focus}`}>
                  <span className="block text-[17px] font-semibold leading-snug">{product.label.productName}</span>
                  <span className="mt-0.5 block text-[14px] text-faint">{formatDate(product.lastSeenAt)}에 확인한 포장</span>
                </button>
                {opened === product.id && <ProductDetail product={product} busy={busy} onUse={() => onUse(product.label)} onPhoto={onPhoto} />}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
