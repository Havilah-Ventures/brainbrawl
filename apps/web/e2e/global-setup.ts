import { localDb } from './db';

/**
 * Clears rate-limit windows in the local database, so repeated runs from one machine (one IP)
 * don't trip the create and join limits.
 */
export default async function globalSetup(): Promise<void> {
  const sql = localDb();
  try {
    await sql`delete from public.rate_limits`;
  } finally {
    await sql.end();
  }
}
