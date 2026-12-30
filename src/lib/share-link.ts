import type { Status } from './assessment-rules.ts';
import { formatNutrient, NUTRIENT_IDS, NUTRIENT_STATES, parseLabel, QUALIFIERS, VISIBILITIES, type Label } from './label.ts';
import { isDryMatter } from './nutrient-conversion.ts';
import { parseProfile, type PetProfile } from './profile.ts';

// 결과를 링크 안에 담는다. 주소의 # 뒤는 서버로 전송되지 않으므로 성분표와 질환 정보가 서버에 남지 않는다.
// 받은 쪽은 판정을 그대로 믿지 않고, 담긴 성분표와 조건으로 다시 판정한다.

export type SharedResult = { label: Label; profile: PetProfile; status: Status };

const VERSION = 1;
const STATUSES: Status[] = ['red', 'gray', 'amber', 'green'];
const MAX_LINK_LENGTH = 30_000;
const MAX_JSON_BYTES = 200_000;

function pack({ label, profile, status }: SharedResult): unknown[] {
  // 표기가 없는 항목은 parseLabel이 같은 상태로 되살리므로 뺀다.
  const missing = label.analysisVisibility === 'complete' ? 'not_declared' : 'unreadable';
  return [
    VERSION,
    STATUSES.indexOf(status),
    label.productName,
    VISIBILITIES.indexOf(label.ingredientsVisibility),
    VISIBILITIES.indexOf(label.analysisVisibility),
    label.ingredients,
    label.nutrients
      .filter((n) => n.state !== missing)
      .map((n) => [
        NUTRIENT_IDS.indexOf(n.id),
        NUTRIENT_STATES.indexOf(n.state),
        ...(n.state === 'declared' ? [n.value, n.unit, QUALIFIERS.indexOf(n.qualifier), ...(isDryMatter(n) ? [n.evidence] : [])] : []),
      ]),
    profile.conditions,
    profile.allergies,
    profile.suspectedAllergies,
    profile.avoidIngredients,
    profile.otherConditions,
    ...(label.uncertainIngredients ? [label.uncertainIngredients] : []),
  ];
}

function unpack(raw: unknown): SharedResult | null {
  if (!Array.isArray(raw) || raw[0] !== VERSION) return null;
  const [, status, productName, ingredientsVisibility, analysisVisibility, ingredients, nutrients, conditions, allergies, suspectedAllergies, avoidIngredients, otherConditions, uncertainIngredients] = raw;
  if (!Array.isArray(nutrients)) return null;
  const label = parseLabel({
    productName,
    ingredientsVisibility: VISIBILITIES[ingredientsVisibility],
    analysisVisibility: VISIBILITIES[analysisVisibility],
    ingredients,
    uncertainIngredients,
    nutrients: nutrients.filter(Array.isArray).map(([id, state, value, unit, qualifier, evidence]) => {
      const nutrient = { id: NUTRIENT_IDS[id], state: NUTRIENT_STATES[state], value, unit, qualifier: QUALIFIERS[qualifier] ?? 'unknown', evidence: null };
      return { ...nutrient, evidence: evidence ?? (nutrient.state === 'declared' ? formatNutrient(nutrient) : null) };
    }),
  });
  const profile = parseProfile({ conditions, otherConditions, allergies, suspectedAllergies, avoidIngredients });
  return label && profile && STATUSES[status] ? { label, profile, status: STATUSES[status] } : null;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const fromBase64Url = (text: string) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function readAll(stream: ReadableStream<Uint8Array>, limit: number): Promise<Uint8Array> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > limit) {
      await reader.cancel();
      throw new Error('shared result is too large');
    }
    chunks.push(value);
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

const END = 'z';

/**
 * 끝에 글자를 하나 붙인다. 주소가 -나 _로 끝나면 메신저가 그 글자를 링크에서 빼는 경우가 있다.
 * 첫 글자는 압축 여부다. 압축을 지원하지 않는 오래된 브라우저는 압축하지 않고 보낸다.
 */
export async function encodeShare(shared: SharedResult): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(pack(shared)));
  if (typeof CompressionStream === 'undefined') return `0${toBase64Url(json)}${END}`;
  const stream = new Blob([json]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return `1${toBase64Url(await readAll(stream, MAX_JSON_BYTES))}${END}`;
}

/** 잘리거나 고쳐진 링크이면 null을 돌려준다. */
export async function decodeShare(text: string): Promise<SharedResult | null> {
  if (text.length > MAX_LINK_LENGTH || !text.endsWith(END)) return null;
  try {
    let bytes = fromBase64Url(text.slice(1, -1));
    if (text[0] === '1') bytes = new Uint8Array(await readAll(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')), MAX_JSON_BYTES));
    else if (text[0] !== '0') return null;
    return unpack(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
}
