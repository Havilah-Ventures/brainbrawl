import 'server-only';
import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Analytics context (ADR-0025): the browser's language and a coarse country, read by the server
 * from the request and passed to the database as headers, where the event triggers read them
 * (supabase/migrations/20261221120000_analytics_events.sql). The IP address is never passed on.
 */
export interface AnalyticsContext {
  /** A BCP 47 tag such as `en` or `pt-BR`, from the browser's Accept-Language. */
  lang?: string;
  /** Two letters, from the hosting platform's edge (Vercel's x-vercel-ip-country). */
  country?: string;
}

/** The header names the database reads. Only our server sets them (the secret-key client). */
export const ANALYTICS_HEADERS = {
  lang: 'x-qc-lang',
  country: 'x-qc-country',
  referral: 'x-qc-referral',
} as const;

const LANG = /^[a-z]{2,3}(-([A-Z]{2}|[A-Z][a-z]{3}|[0-9]{3}))?$/;
const COUNTRY = /^[A-Z]{2}$/;

/** The first language the browser asks for, as a short tag (`pt-br` → `pt-BR`), or undefined. */
export function parseLanguage(acceptLanguage: string | null): string | undefined {
  const first = acceptLanguage?.split(',')[0]?.split(';')[0]?.trim();
  if (!first) return undefined;
  const [language = '', sub] = first.split('-');
  const tag = [language.toLowerCase()];
  if (sub !== undefined) {
    // A script (Hant) is title case; a region (BR, 419) is capitals.
    tag.push(
      sub.length === 4
        ? sub.charAt(0).toUpperCase() + sub.slice(1).toLowerCase()
        : sub.toUpperCase(),
    );
  }
  const joined = tag.join('-');
  return LANG.test(joined) ? joined : undefined;
}

/** Two capital letters, or undefined (missing locally, or an unexpected value). */
export function parseCountry(value: string | null): string | undefined {
  const country = value?.trim().toUpperCase();
  return country && COUNTRY.test(country) ? country : undefined;
}

export function analyticsContextFrom(headers: Headers): AnalyticsContext {
  return {
    lang: parseLanguage(headers.get('accept-language')),
    country: parseCountry(headers.get('x-vercel-ip-country')),
  };
}

const store = new AsyncLocalStorage<AnalyticsContext>();

/** Runs a command with the caller's context available to every database call it makes. */
export function withAnalytics<T>(context: AnalyticsContext, run: () => Promise<T>): Promise<T> {
  return store.run(context, run);
}

/** The headers for the current command's database calls; empty outside a command. */
export function analyticsHeaders(): Record<string, string> {
  const context = store.getStore();
  const headers: Record<string, string> = {};
  if (context?.lang) headers[ANALYTICS_HEADERS.lang] = context.lang;
  if (context?.country) headers[ANALYTICS_HEADERS.country] = context.country;
  return headers;
}

/** The secret-key client's fetch: adds the current command's analytics headers. */
export const fetchWithAnalytics: typeof fetch = (input, init) => {
  const extra = Object.entries(analyticsHeaders());
  if (extra.length === 0) return fetch(input, init);
  const headers = new Headers(init?.headers);
  for (const [name, value] of extra) headers.set(name, value);
  return fetch(input, { ...init, headers });
};
