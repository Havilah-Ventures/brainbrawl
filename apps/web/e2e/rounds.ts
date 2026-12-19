import type { Page } from '@playwright/test';
import type { localDb } from './db';

const LETTERS = ['A', 'B', 'C', 'D'] as const;

/** The slot (0–3) holding the right answer in round `no`, as the phones show it. */
export async function correctSlot(
  sql: ReturnType<typeof localDb>,
  code: string,
  no: number,
): Promise<number> {
  const [row] = await sql<{ slot: number }[]>`
    select array_position(r.option_order, q.correct_index) - 1 as slot
    from public.rounds r
    join public.games g on g.id = r.game_id
    join public.rooms m on m.id = g.room_id
    join public.questions q on q.id = r.question_id
    where m.code = ${code} and r.round_no = ${no}
    order by g.seq desc
    limit 1`;
  if (!row) throw new Error(`No round ${String(no)} in room ${code}`);
  return row.slot;
}

/** The answer button in `slot` (0–3). */
export const answer = (page: Page, slot: number) =>
  page.getByRole('button', { name: new RegExp(`^Answer ${LETTERS[slot] ?? 'A'}:`) });

/** The revealed right answer in `slot`, as screen readers hear it. */
export const revealedAnswer = (page: Page, slot: number) =>
  page.getByRole('button', {
    name: new RegExp(`^Answer ${LETTERS[slot] ?? 'A'}:.*correct answer`),
  });
