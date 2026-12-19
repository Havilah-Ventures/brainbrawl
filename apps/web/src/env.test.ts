import { afterEach, describe, expect, it, vi } from 'vitest';

const valid = {
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
  SUPABASE_SECRET_KEY: 'sb_secret_test',
  RATE_LIMIT_SECRET: 'x'.repeat(32),
};

async function freshEnv(values: Partial<typeof valid>) {
  vi.resetModules();
  for (const [name, value] of Object.entries(valid))
    vi.stubEnv(name, values[name as keyof typeof valid] ?? value);
  return import('./env');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('env', () => {
  it('reads valid settings', async () => {
    const env = await freshEnv({});
    expect(env.serverEnv().SUPABASE_SECRET_KEY).toBe('sb_secret_test');
    expect(env.clientEnv()).not.toHaveProperty('SUPABASE_SECRET_KEY');
  });

  it('names what is wrong, never its value', async () => {
    const env = await freshEnv({
      SUPABASE_SECRET_KEY: 'eyJ-an-old-service-role-key',
      RATE_LIMIT_SECRET: 'short',
    });
    expect(() => env.serverEnv()).toThrow('SUPABASE_SECRET_KEY, RATE_LIMIT_SECRET');
    expect(() => env.serverEnv()).not.toThrow('eyJ');
  });

  it('takes the public address without a trailing slash, and leaves it out when unset', async () => {
    let env = await freshEnv({});
    expect(env.clientEnv().NEXT_PUBLIC_SITE_URL).toBeUndefined();
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://brainbrawl-psi.vercel.app/');
    vi.resetModules();
    env = await import('./env');
    expect(env.clientEnv().NEXT_PUBLIC_SITE_URL).toBe('https://brainbrawl-psi.vercel.app');
  });

  it('rejects a publishable key in the wrong slot', async () => {
    const env = await freshEnv({ NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_oops' });
    expect(() => env.clientEnv()).toThrow('NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  });
});
