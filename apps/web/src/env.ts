import { z } from 'zod';

// The only file that reads process.env (docs/tech/03#rules, enforced by lint). Settings are
// validated when first used, so a missing or malformed one fails with a clear message.

const ClientEnv = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url({ protocol: /^https?$/ }),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.string().startsWith('sb_publishable_'),
  /**
   * The game's permanent public address, for invite links and QR codes. Unset locally, where
   * links use the address the page was opened on (a phone on the same Wi-Fi needs that).
   */
  NEXT_PUBLIC_SITE_URL: z
    .url({ protocol: /^https?$/ })
    .transform((url) => url.replace(/\/+$/, ''))
    .optional(),
});

const ServerEnv = ClientEnv.extend({
  SUPABASE_SECRET_KEY: z.string().startsWith('sb_secret_'),
  /** Keys IP addresses for rate limits (an HMAC), so raw IPs are never stored. */
  RATE_LIMIT_SECRET: z.string().min(32),
  /**
   * Keys move codes (ADR-0036): HMACs of the code and take-back secret, and the encryption of the
   * session a move hands over. Optional so the rest of the game runs without it; moving needs it.
   */
  MOVE_CODE_KEY: z.string().min(32).optional(),
});

export type ClientEnv = z.infer<typeof ClientEnv>;
export type ServerEnv = z.infer<typeof ServerEnv>;

function parse<T>(
  schema: z.ZodType<T>,
  values: Record<string, string | undefined>,
  side: string,
): T {
  const result = schema.safeParse(values);
  if (!result.success) {
    const names = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(
      `Invalid or missing ${side} environment variables: ${names}. See .env.example.`,
    );
  }
  return result.data;
}

let client: ClientEnv | undefined;
let server: ServerEnv | undefined;

/** Safe in the browser: Next inlines NEXT_PUBLIC_* names, so each is read by its full name. */
export function clientEnv(): ClientEnv {
  client ??= parse(
    ClientEnv,
    {
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      // An empty value (as in .env.example) means unset.
      NEXT_PUBLIC_SITE_URL:
        process.env.NEXT_PUBLIC_SITE_URL === '' ? undefined : process.env.NEXT_PUBLIC_SITE_URL,
    },
    'client',
  );
  return client;
}

/** Server only. Secrets never reach the browser bundle: this throws if called there. */
export function serverEnv(): ServerEnv {
  if (typeof window !== 'undefined') throw new Error('serverEnv() called in the browser');
  server ??= parse(ServerEnv, process.env, 'server');
  return server;
}

/**
 * The absolute base for link-preview URLs (og:image): the permanent public address in production,
 * the deployment's own address on a Vercel preview (Vercel sets VERCEL_URL), localhost otherwise.
 */
export function siteBaseUrl(): URL {
  // Needs only these two settings, so pages build without the Supabase ones (as in CI).
  const site = ClientEnv.shape.NEXT_PUBLIC_SITE_URL.safeParse(
    process.env.NEXT_PUBLIC_SITE_URL === '' ? undefined : process.env.NEXT_PUBLIC_SITE_URL,
  );
  if (!site.success) throw new Error('Invalid NEXT_PUBLIC_SITE_URL. See .env.example.');
  const vercel = z.string().min(1).safeParse(process.env.VERCEL_URL);
  return new URL(
    site.data ?? (vercel.success ? `https://${vercel.data}` : 'http://localhost:3000'),
  );
}

/**
 * The public origin that every production request should be on (ADR-0029), or null outside
 * production (Vercel previews and development keep their own addresses).
 */
export function canonicalOrigin(): string | null {
  if (process.env.VERCEL_ENV !== 'production') return null;
  const site = ClientEnv.shape.NEXT_PUBLIC_SITE_URL.safeParse(
    process.env.NEXT_PUBLIC_SITE_URL === '' ? undefined : process.env.NEXT_PUBLIC_SITE_URL,
  );
  return site.success && site.data ? site.data : null;
}

/**
 * The Daily's switch (CLAUDE.md: feature flags for the Daily). Off unless DAILY_ENABLED is `on`:
 * set it on Vercel previews to try the Daily; production stays off until launch. Read per request,
 * so a change needs no new build.
 */
export function dailyEnabled(): boolean {
  return process.env.DAILY_ENABLED === 'on';
}

/**
 * Google sign-in's switch (ADR-0036). Off unless GOOGLE_SIGN_IN is `on`: the button and the
 * sign-in pages appear only once the Google client is set up in Supabase. Read per request.
 */
export function googleSignInEnabled(): boolean {
  return process.env.GOOGLE_SIGN_IN === 'on';
}

/**
 * Crews' switch (ADR-0033). Off unless CREWS is `on`: the crew pages and the links to them appear
 * only then. Crown matches need each crew's own pilot switch as well. Read per request.
 */
export function crewsEnabled(): boolean {
  return process.env.CREWS === 'on';
}

/**
 * TV mode's switch (ADR-0035). Off unless TV_MODE is `on`: `/tv` and the host's Show on a big
 * screen appear only then. Read per request.
 */
export function tvEnabled(): boolean {
  return process.env.TV_MODE === 'on';
}

/**
 * The new rounds' switch (ADR-0037). Off unless ROUNDS is `on`: new games then play `classic@v3`
 * (true or false, closest number, picture and sound rounds, surprises and the new awards); off,
 * they play `classic@v2` as before. Games already started keep their own ruleset. Read per request.
 */
export function roundsEnabled(): boolean {
  return process.env.ROUNDS === 'on';
}

/**
 * Scenes' switch (ADR-0044). Off unless SCENES is `on`: the host's Scene setting appears only then,
 * and rooms store no scene. Host and solo setup are static pages, so they read it at build time:
 * changing it takes a new deployment.
 */
export function scenesEnabled(): boolean {
  return process.env.SCENES === 'on';
}

/** How the app is running, for the content security policy (ADR-0034). */
export function runtimeMode(): { dev: boolean; preview: boolean } {
  return {
    dev: process.env.NODE_ENV === 'development',
    preview: process.env.VERCEL_ENV === 'preview',
  };
}
