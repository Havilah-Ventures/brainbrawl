import postgres from 'postgres';

const LOCAL_DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

/**
 * Clears rate-limit windows in the local database, so repeated runs from one machine (one IP)
 * don't trip the create and join limits. Refuses anything but a local database.
 */
export default async function globalSetup(): Promise<void> {
  const url = process.env.DB_URL ?? LOCAL_DB;
  if (!/@(127\.0\.0\.1|localhost):/.test(url))
    throw new Error('e2e tests run only against a local database');
  const sql = postgres(url, { max: 1, onnotice: () => undefined });
  try {
    await sql`delete from public.rate_limits`;
  } finally {
    await sql.end();
  }
}
