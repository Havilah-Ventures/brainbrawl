import postgres from 'postgres';

const LOCAL_DB = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';

/** The local database, for setup and for reading what the screens can't show. Local only. */
export function localDb() {
  const url = process.env.DB_URL ?? LOCAL_DB;
  if (!/@(127\.0\.0\.1|localhost):/.test(url))
    throw new Error('e2e tests run only against a local database');
  return postgres(url, { max: 1, onnotice: () => undefined });
}
