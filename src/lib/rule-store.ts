import { BUILT_IN_RULES, INGREDIENTS, RULES, type IngredientId, type Rule, type RuleCheck, type RuleSet, type RuleTarget } from './assessment-rules.ts';
import { NUTRIENT_IDS } from './label.ts';
import { ALLERGENS, CONDITIONS, type AllergenId, type ConditionId } from './profile.ts';

// Supabase의 assessment_rules에서 판독 기준을 읽는다. 서버에서만 쓴다.
//
// 안전 원칙: 코드에 든 기본 규칙(RULES) 위에 DB 규칙을 덮어쓴다.
// - DB를 읽지 못하면 마지막으로 읽은 규칙, 그것도 없으면 기본 규칙으로 판정한다.
// - DB에서 줄이 지워지거나 값이 잘못되면 같은 id의 기본 규칙이 남는다. 규칙을 끄려면 enabled를 false로 바꾼다.

const COLUMNS = [
  'id', 'enabled', 'sort_order', 'target_kind', 'target_id', 'check_kind', 'ingredient', 'ingredient_name', 'ingredient_terms',
  'nutrient', 'limit_basis', 'limit_value', 'limit_over', 'status', 'detail', 'reference_name', 'source', 'reviewed_at', 'updated_at',
] as const;
type Row = Partial<Record<(typeof COLUMNS)[number], unknown>>;

const FRESH_MS = 5 * 60_000;
const RETRY_MS = 30_000;
const TIMEOUT_MS = 2_500;

const isText = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';
const oneOf = <T extends string>(values: readonly T[], value: unknown) => values.find((v) => v === value);

function parseTarget({ target_kind, target_id }: Row): RuleTarget | null {
  if (target_kind === 'all') return { kind: 'all' };
  if (target_kind === 'condition') {
    const id = oneOf(Object.keys(CONDITIONS) as ConditionId[], target_id);
    return id ? { kind: 'condition', id } : null;
  }
  if (target_kind === 'allergy') {
    const id = oneOf(Object.keys(ALLERGENS) as AllergenId[], target_id);
    return id ? { kind: 'allergy', id } : null;
  }
  return null;
}

function parseCheck(row: Row): RuleCheck | null {
  if (row.check_kind === 'ingredient') {
    const ingredient = oneOf(Object.keys(INGREDIENTS) as IngredientId[], row.ingredient);
    return ingredient ? { kind: 'ingredient', ingredient } : null;
  }
  if (row.check_kind === 'ingredient_terms') {
    const terms = row.ingredient_terms;
    if (!isText(row.ingredient_name) || !Array.isArray(terms) || terms.length === 0 || !terms.every(isText)) return null;
    return { kind: 'ingredient_terms', name: row.ingredient_name, terms };
  }
  if (row.check_kind === 'nutrient_limit') {
    const nutrient = oneOf(NUTRIENT_IDS, row.nutrient);
    const basis = oneOf(['mg_per_100kcal', 'dry_matter_percent'] as const, row.limit_basis);
    const over = oneOf(['at_or_above', 'above'] as const, row.limit_over);
    const value = row.limit_value;
    if (!nutrient || !basis || !over || typeof value !== 'number' || !(value > 0)) return null;
    // 출처 없는 수치는 쓰지 않는다.
    if (!isText(row.detail) || !isText(row.reference_name) || !isText(row.source) || !row.source.startsWith('https://')) return null;
    return { kind: 'nutrient_limit', nutrient, limit: { basis, value, over, text: row.detail, reference: { name: row.reference_name, url: row.source } } };
  }
  return null;
}

export function parseRule(row: Row): Rule | null {
  const target = parseTarget(row);
  const check = parseCheck(row);
  const status = oneOf(['red', 'gray', 'amber'] as const, row.status);
  if (!target || !check || !status || !isText(row.id) || !isText(row.detail) || !isText(row.source)) return null;
  // 공개 기준 수치는 주의까지만 내린다(Hank 결정).
  if (check.kind === 'nutrient_limit' && status !== 'amber') return null;
  return { id: row.id, target, check, status, detail: row.detail, source: row.source, reviewedAt: isText(row.reviewed_at) ? row.reviewed_at : null };
}

/** 기본 규칙 위에 DB의 줄을 덮어쓴다. problems에는 쓰지 못한 줄의 id가 있다. */
export function mergeRules(rows: Row[]): RuleSet & { problems: string[] } {
  const merged = new Map(RULES.map((rule, i) => [rule.id, { rule, order: (i + 1) * 10 }]));
  const problems: string[] = [];
  for (const row of rows) {
    const id = String(row.id);
    if (row.enabled === false) {
      merged.delete(id);
      continue;
    }
    const rule = parseRule(row);
    if (rule) merged.set(id, { rule, order: typeof row.sort_order === 'number' ? row.sort_order : 1000 });
    else problems.push(id);
  }
  const updated = rows.map((row) => row.updated_at).filter(isText).sort().at(-1);
  return {
    rules: [...merged.values()].sort((a, b) => a.order - b.order).map(({ rule }) => rule),
    version: updated ? `db ${updated}` : BUILT_IN_RULES.version,
    problems,
  };
}

async function fetchRows(): Promise<Row[]> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Supabase is not configured');
  const res = await fetch(`${url}/rest/v1/assessment_rules?select=${COLUMNS.join(',')}&order=sort_order,id`, {
    headers: { apikey: key },
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`assessment_rules responded ${res.status}`);
  const rows = await res.json();
  if (!Array.isArray(rows)) throw new Error('assessment_rules returned an unexpected body');
  return rows;
}

let current: RuleSet = BUILT_IN_RULES;
let nextLoad = 0;
let loading: Promise<void> | null = null;

/** 지금 쓸 판독 기준. 실패하지 않으며, DB에서 바꾼 내용은 5분 안에 반영된다. */
export async function loadRules(): Promise<RuleSet> {
  if (Date.now() >= nextLoad) {
    loading ??= fetchRows()
      .then((rows) => {
        const { problems, ...set } = mergeRules(rows);
        if (problems.length > 0) console.error('Ignored invalid assessment rules:', problems.join(', '));
        current = set;
        nextLoad = Date.now() + FRESH_MS;
      })
      .catch((err) => {
        console.error('Assessment rules not loaded, using', current.version, err);
        nextLoad = Date.now() + RETRY_MS;
      })
      .finally(() => {
        loading = null;
      });
    await loading;
  }
  return current;
}
