'use client';

import type { CommandError, NewsSource } from '@quizcrown/contracts';
import { CircleAlert, MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import formStyles from '@/components/ui/form.module.css';
import { ScreenHeader } from '@/components/ui/screen-header';
import { t } from '@/copy';
import { errorText } from '@/features/entry/error-text';
import { cn } from '@/lib/cn';
import { preloadWhenIdle } from '@/lib/preload';
import { joinNewsAction } from './actions';
import styles from './news.module.css';

export interface CountryOption {
  code: string;
  name: string;
}

interface NewsFormProps {
  source: NewsSource;
  countries: readonly CountryOption[];
}

// What the browser can check before sending; the server checks it all again.
const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/**
 * Get news (ADR-0019, design guide §13.1d): email, an optional country, and two ticks, adults only.
 * The answer is the same whether the address was new or not. A hidden field catches bots.
 */
export function NewsForm({ source, countries }: NewsFormProps) {
  const [email, setEmail] = useState('');
  const [country, setCountry] = useState('');
  const [adult, setAdult] = useState(false);
  const [consent, setConsent] = useState(false);
  const [website, setWebsite] = useState('');
  const [emailInvalid, setEmailInvalid] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const id = useId();
  // Fetch Supabase once the page is idle, so the first tap doesn't wait for it.
  useEffect(() => preloadWhenIdle(() => import('@/lib/supabase-browser')), []);

  async function send() {
    if (!EMAIL.test(email.trim())) {
      setEmailInvalid(true);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      // Supabase loads here, on the first tap, not with the page (bundle budget).
      const { ensureSignedIn } = await import('@/lib/supabase-browser');
      await ensureSignedIn();
      const result = await joinNewsAction({
        email,
        country: country === '' ? null : country,
        adult,
        consent,
        source,
        website,
      });
      if (result.ok) setDone(true);
      else setError(result.error);
    } catch {
      setError('state.error.title');
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="flex flex-1 flex-col gap-4">
        <ScreenHeader title={t('news.title')} back="/" />
        <div className={styles.done} role="status">
          <MailCheck aria-hidden="true" />
          <h2 className="type-display-m">{t('news.done.title')}</h2>
          <p>{t('news.done.body')}</p>
        </div>
        <Button asChild variant="secondary" size="lg" block>
          <Link href="/">{t('news.done.home')}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-1 flex-col gap-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void send();
      }}
    >
      <ScreenHeader title={t('news.title')} back="/" />
      <p className={styles.lead}>{t('news.lead')}</p>

      <div className={formStyles.field}>
        <label className={formStyles.label} htmlFor={`${id}-email`}>
          {t('news.email')}
        </label>
        <input
          id={`${id}-email`}
          className={formStyles.input}
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={254}
          required
          value={email}
          aria-invalid={emailInvalid}
          aria-describedby={emailInvalid ? `${id}-email-error` : undefined}
          onChange={(event) => {
            setEmail(event.target.value);
            setEmailInvalid(false);
          }}
        />
        {emailInvalid ? (
          <p
            id={`${id}-email-error`}
            className={cn(formStyles.message, formStyles.error)}
            role="alert"
          >
            <CircleAlert aria-hidden="true" />
            {t('news.emailInvalid')}
          </p>
        ) : null}
      </div>

      <div className={formStyles.field}>
        <label className={formStyles.label} htmlFor={`${id}-country`}>
          {t('news.country')}
        </label>
        <select
          id={`${id}-country`}
          className={cn(formStyles.input, styles.select)}
          autoComplete="country"
          value={country}
          onChange={(event) => {
            setCountry(event.target.value);
          }}
        >
          <option value="">{t('news.countryNone')}</option>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </div>

      {/* People never see or reach this field; bots fill it in. */}
      <div className={styles.trap} aria-hidden="true">
        <label htmlFor={`${id}-website`}>{t('news.trap')}</label>
        <input
          id={`${id}-website`}
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={website}
          onChange={(event) => {
            setWebsite(event.target.value);
          }}
        />
      </div>

      <div className="grid gap-3">
        <label className={styles.tick}>
          <input
            type="checkbox"
            checked={adult}
            onChange={(event) => {
              setAdult(event.target.checked);
            }}
          />
          <span>{t('news.adult')}</span>
        </label>
        <label className={styles.tick}>
          <input
            type="checkbox"
            checked={consent}
            onChange={(event) => {
              setConsent(event.target.checked);
            }}
          />
          <span>{t('news.consent')}</span>
        </label>
        <p className={styles.small}>{t('news.minors')}</p>
      </div>

      {error ? (
        <p className={cn(formStyles.message, formStyles.error)} role="alert">
          <CircleAlert aria-hidden="true" />
          {errorText(error)}
        </p>
      ) : null}

      <div className="mt-auto grid gap-3">
        <Button
          type="submit"
          size="lg"
          block
          disabled={busy || !adult || !consent || email.trim() === ''}
          aria-busy={busy}
        >
          {t('news.submit')}
        </Button>
        <p className={styles.small}>
          {t('news.private')}{' '}
          <Link className="underline" href="/privacy">
            {t('home.privacy')}
          </Link>
        </p>
      </div>
    </form>
  );
}
