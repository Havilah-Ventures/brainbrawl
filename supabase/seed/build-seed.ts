// Validates the curated question bank and the written Dailies, and regenerates seed.sql
// (docs/tech/04#question-bank-files).
// Run with `pnpm seed:build`. Node runs this TypeScript directly; no build step.
// Hand-written questions are approved by the PR that adds them, so each row is loaded as approved.

import { readFile, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  ASSET_MAX_BYTES,
  SeedDaily,
  answerPositionBalance,
  trueFalseBalance,
  seedQuestionFile,
  type SeedQuestion,
} from '../../packages/contracts/src/bank.ts';
import { CATEGORY_IDS } from '../../packages/contracts/src/index.ts';
import { WORLD_REGIONS, regionBalance } from '../../packages/contracts/src/regions.ts';

/** The longest game a host can choose (classic@v1 question counts); every category must fill it. */
const LONGEST_GAME = 20;

const here = import.meta.dirname;
const out = join(here, 'seed.sql');

/** A SQL string literal. Standard strings: only the quote needs doubling. */
const lit = (value: string) => `'${value.replaceAll("'", "''")}'`;
const arr = (values: readonly string[]) =>
  values.length === 0 ? `'{}'::text[]` : `array[${values.map(lit).join(', ')}]::text[]`;

const num = (value: number | null) => (value === null ? 'null' : String(value));
const opt = (value: string | null | undefined) => (value == null ? 'null' : lit(value));

/** The type's own columns: options, key, number answer and file (ADR-0037). */
function typeColumns(q: SeedQuestion) {
  const none = { answer: null, unit: null, decimals: null, alt: null, asset: null };
  switch (q.type) {
    case 'trueFalse':
      return { ...none, options: ['True', 'False'], correct: q.answer ? 0 : 1 };
    case 'closest':
      return {
        ...none,
        options: [],
        correct: null,
        answer: q.answer,
        unit: q.unit,
        decimals: q.decimals,
        alt: q.altAnswer ?? null,
      };
    case 'picture':
      return {
        ...none,
        options: q.options,
        correct: q.correct,
        asset: { ...q.picture, clipMs: null },
      };
    case 'sound':
      return { ...none, options: q.options, correct: q.correct, asset: q.sound };
    case 'choice':
      return { ...none, options: q.options, correct: q.correct };
  }
}

const row = (category: string, q: SeedQuestion, deeper: string | null = null) => {
  const t = typeColumns(q);
  return `  (${[
    lit(q.ref),
    lit(category),
    lit(q.text),
    arr(t.options),
    num(t.correct),
    lit(q.explanation),
    lit(q.source.url),
    lit(q.source.quote),
    lit(q.difficulty),
    lit(q.ageRating),
    arr(q.regions),
    arr(q.tags),
    lit(q.status),
    'now()',
    deeper === null ? 'null' : lit(deeper),
    lit(q.type),
    num(t.answer),
    opt(t.unit),
    num(t.decimals),
    opt(t.alt),
    opt(t.asset?.file),
    opt(t.asset?.alt),
    opt(t.asset?.licence),
    num(t.asset?.clipMs ?? null),
  ].join(', ')})`;
};

const problems: string[] = [];
const rows: string[] = [];

// ── Written Dailies (ADR-0024) ──────────────────────────────────────────────
// One file per date. Their questions join their categories: held out of rooms until their day
// has passed everywhere, then part of the pool, so they count in each category's balance too.
type Live = Pick<SeedQuestion, 'ref' | 'regions' | 'ageRating'> & { correct?: number };
const dailyLive = new Map<string, Live[]>();
const dailies: SeedDaily[] = [];
for (const name of (await readdir(join(here, 'dailies')))
  .filter((f) => f.endsWith('.json'))
  .sort()) {
  let json: unknown;
  try {
    json = JSON.parse(await readFile(join(here, 'dailies', name), 'utf8'));
  } catch (error) {
    problems.push(`dailies/${name}: ${error instanceof Error ? error.message : String(error)}`);
    continue;
  }
  const parsed = SeedDaily.safeParse(json);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      problems.push(`dailies/${name} ${issue.path.join('.')}: ${issue.message}`);
    }
    continue;
  }
  if (name !== `${parsed.data.date}.json`) {
    problems.push(`dailies/${name}: the file is named for its date (${parsed.data.date}.json)`);
  }
  dailies.push(parsed.data);
  for (const q of parsed.data.questions) {
    rows.push(row(q.category, { ...q, type: 'choice', status: 'approved' }, q.deeper));
    dailyLive.set(q.category, [...(dailyLive.get(q.category) ?? []), q]);
  }
}
const dailyRefs = new Set(dailies.flatMap((d) => d.questions.map((q) => q.ref)));
const counts: string[] = [];
const report: string[] = [];

for (const category of CATEGORY_IDS) {
  const file = join(here, 'questions', `${category}.json`);
  let json: unknown;
  try {
    json = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    problems.push(`${category}.json: ${error instanceof Error ? error.message : String(error)}`);
    continue;
  }
  const parsed = seedQuestionFile(category).safeParse(json);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      problems.push(`${category}.json ${issue.path.join('.')}: ${issue.message}`);
    }
    continue;
  }
  rows.push(...parsed.data.map((q) => row(category, q)));
  counts.push(`${category} ${String(parsed.data.length)}`);
  for (const q of parsed.data) {
    if (dailyRefs.has(q.ref)) problems.push(`${category}.json: ${q.ref} is also a Daily question`);
  }

  // Fair for the world (ADR-0026), over the questions in play, the Dailies' included.
  const live: Live[] = [
    ...parsed.data.filter((q) => q.status === 'approved'),
    ...(dailyLive.get(category) ?? []),
  ];
  const balance = regionBalance(
    category,
    live.map((q) => ({ ref: q.ref, regions: q.regions, familySafe: q.ageRating === 'all' })),
    LONGEST_GAME,
  );
  problems.push(...balance.problems);
  // Answer positions (ADR-0026 rule 8): each of A–D holds 20–30% of the answers.
  // Over four-answer questions only: true or false keeps its own balance, closest has no slot.
  const slotted = [
    ...parsed.data.filter(
      (q) =>
        q.status === 'approved' &&
        (q.type === 'choice' || q.type === 'picture' || q.type === 'sound'),
    ),
    ...(dailyLive.get(category) ?? []),
  ];
  problems.push(
    ...answerPositionBalance(
      category,
      slotted.flatMap((q) => ('correct' in q && q.correct !== undefined ? [q.correct] : [])),
    ).problems,
  );
  problems.push(
    ...trueFalseBalance(
      category,
      parsed.data.flatMap((q) =>
        q.status === 'approved' && q.type === 'trueFalse' ? [q.answer] : [],
      ),
    ),
  );
  // Every picture and sound is in supabase/seed/assets/, small enough for a cheap phone.
  for (const q of parsed.data) {
    const asset = q.type === 'picture' ? q.picture : q.type === 'sound' ? q.sound : null;
    if (asset === null) continue;
    const kind = q.type === 'picture' ? 'pictures' : 'sounds';
    try {
      const size = (await stat(join(here, 'assets', asset.file))).size;
      if (size > ASSET_MAX_BYTES[kind]) {
        problems.push(
          `${category}.json: ${q.ref}'s file is ${String(Math.ceil(size / 1024))} KB (${kind} at most ${String(ASSET_MAX_BYTES[kind] / 1024)} KB)`,
        );
      }
    } catch {
      problems.push(`${category}.json: ${q.ref}'s file assets/${asset.file} is missing`);
    }
  }
  const shares = WORLD_REGIONS.flatMap((region) => {
    const n = balance.byRegion[region] ?? 0;
    return n > 0 ? [`${region} ${String(Math.round((100 * n) / live.length))}%`] : [];
  });
  report.push(
    `  ${category.padEnd(10)} ${String(live.length).padStart(4)} live · ${String(live.length - balance.tagged).padStart(4)} global` +
      (shares.length > 0 ? ` · ${shares.join(', ')}` : ''),
  );
}

if (problems.length > 0) {
  console.error(
    `Question bank has ${String(problems.length)} problem(s):\n  ${problems.join('\n  ')}`,
  );
  process.exit(1);
}

const dates = new Set<string>();
const refs = new Set<string>();
for (const d of dailies) {
  if (dates.has(d.date)) problems.push(`Two Dailies for ${d.date}`);
  dates.add(d.date);
  for (const q of d.questions) {
    if (refs.has(q.ref)) problems.push(`${q.ref} is in two Dailies`);
    refs.add(q.ref);
  }
}
if (problems.length > 0) {
  console.error(`Dailies have ${String(problems.length)} problem(s):\n  ${problems.join('\n  ')}`);
  process.exit(1);
}

const dailySql =
  dailies.length === 0
    ? ''
    : `
-- Written Dailies (ADR-0024), from supabase/seed/dailies/*.json. Scheduled only while their date
-- hasn't begun anywhere on Earth (UTC+14), so no one's Daily ever changes under them; a date that
-- has begun keeps what it has. Their questions are then held out of rooms until the day is over.
create temp table seed_dailies (date date primary key, theme text not null) on commit drop;
insert into seed_dailies values
${dailies.map((d) => `  (${lit(d.date)}, ${lit(d.theme)})`).join(',\n')};

delete from public.daily_puzzles p using seed_dailies s
where p.date = s.date and p.source = 'written'
  and p.date > (now() at time zone 'Etc/GMT-14')::date;

insert into public.daily_puzzles (date, source, theme)
select date, 'written', theme from seed_dailies
where date > (now() at time zone 'Etc/GMT-14')::date
on conflict (date) do nothing;

insert into public.daily_questions (date, position, question_id, option_order)
select v.date::date, v.position, q.id, '{0,1,2,3}'
from (values
${dailies.flatMap((d) => d.questions.map((q, i) => `  (${lit(d.date)}, ${String(i + 1)}, ${lit(q.ref)})`)).join(',\n')}
) v(date, position, ref)
join public.questions q on q.ref = v.ref
join public.daily_puzzles p on p.date = v.date::date and p.source = 'written'
on conflict do nothing;
`;

const sql = `-- GENERATED by supabase/seed/build-seed.ts from supabase/seed/questions/*.json and
-- supabase/seed/dailies/*.json. Do not edit.
-- Regenerate with \`pnpm seed:build\`. \`supabase db reset\` loads it after the migrations.

insert into public.categories (id, sort) values
${CATEGORY_IDS.map((id, i) => `  (${lit(id)}, ${String(i + 1)})`).join(',\n')}
on conflict (id) do update set sort = excluded.sort;

-- Upsert by ref: editing a question in its JSON file updates it; retiring keeps the row.
insert into public.questions
  (ref, category_id, text, options, correct_index, explanation, source_url, source_quote,
   difficulty_declared, age_rating, regions, tags, status, approved_at, deeper,
   type, answer_value, unit, decimals, alt_answer, asset_path, asset_alt, asset_licence, clip_ms)
values
${rows.join(',\n')}
on conflict (ref) do update set
  category_id = excluded.category_id,
  text = excluded.text,
  options = excluded.options,
  correct_index = excluded.correct_index,
  explanation = excluded.explanation,
  source_url = excluded.source_url,
  source_quote = excluded.source_quote,
  difficulty_declared = excluded.difficulty_declared,
  age_rating = excluded.age_rating,
  regions = excluded.regions,
  tags = excluded.tags,
  status = excluded.status,
  approved_at = coalesce(questions.approved_at, excluded.approved_at),
  deeper = excluded.deeper,
  type = excluded.type,
  answer_value = excluded.answer_value,
  unit = excluded.unit,
  decimals = excluded.decimals,
  alt_answer = excluded.alt_answer,
  asset_path = excluded.asset_path,
  asset_alt = excluded.asset_alt,
  asset_licence = excluded.asset_licence,
  clip_ms = excluded.clip_ms;
${dailySql}`;

await writeFile(out, sql);
console.log(
  `seed.sql: ${String(rows.length)} questions (${counts.join(', ')}), ${String(dailies.length)} written Dailies`,
);
console.log(`Regions (ADR-0026), live questions by category:\n${report.join('\n')}`);
