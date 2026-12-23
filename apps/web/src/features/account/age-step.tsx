'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import formStyles from '@/components/ui/form.module.css';
import { ScreenHeader } from '@/components/ui/screen-header';
import { t } from '@/copy';
import { ta } from '@/copy/account';
import { errorText } from '@/features/entry/error-text';
import { cn } from '@/lib/cn';
import { useMounted } from '@/lib/use-mounted';
import { checkAgeAction, startGoogleAction } from './actions';
import styles from './account.module.css';
import { rememberWait, waitingPurpose } from './age-wait';

interface AgeStepProps {
  purpose: 'keep' | 'quiz' | 'crew' | 'pass';
  countries: readonly { code: string; name: string }[];
  years: readonly number[];
  again: boolean;
  signedIn: boolean;
}

function youngText(purpose: string): string {
  if (purpose === 'crew') return ta('age.young.crew');
  if (purpose === 'pass') return ta('age.young.pass');
  return ta('age.young.account');
}

/** A5 · Before you sign in (design guide §19): no defaults, and no hint of the age that passes. */
export function AgeStep({ purpose, countries, years, again, signedIn }: AgeStepProps) {
  const id = useId();
  const mounted = useMounted();
  const router = useRouter();
  const [country, setCountry] = useState('');
  const [year, setYear] = useState('');
  const [young, setYoung] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(() => (again ? t('signin.again') : null));

  async function go() {
    setBusy(true);
    setError(null);
    const answer = await checkAgeAction({ purpose, country, birthYear: Number(year) });
    if (!answer.ok) {
      setBusy(false);
      setError(errorText(answer.error));
      return;
    }
    if (answer.value.young) {
      rememberWait(purpose, Date.now());
      setBusy(false);
      setYoung(true);
      return;
    }
    if (signedIn) {
      router.push('/account/name');
      return;
    }
    const google = await startGoogleAction();
    if (!google.ok) {
      setBusy(false);
      setError(errorText(google.error));
      return;
    }
    window.location.assign(google.value.url);
  }

  const waiting = young || (mounted && waitingPurpose() === purpose);
  if (waiting) {
    return (
      <div className="flex flex-1 flex-col gap-4">
        <ScreenHeader title={ta('age.title')} back="/account" />
        <p role="status" className="type-body">
          {youngText(purpose)}
        </p>
        <Button asChild variant="primary" block>
          <Link href="/">{ta('age.young.home')}</Link>
        </Button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-1 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void go();
      }}
    >
      <ScreenHeader title={ta('age.title')} back="/account" />
      <p className={styles.muted}>{ta('age.lead')}</p>
      <div className={formStyles.field}>
        <label className={formStyles.label} htmlFor={`${id}-country`}>
          {ta('age.country')}
        </label>
        <select
          id={`${id}-country`}
          className={cn(formStyles.input, styles.select)}
          value={country}
          autoComplete="country"
          onChange={(event) => {
            setCountry(event.target.value);
          }}
        >
          <option value="">{ta('age.country.choose')}</option>
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className={formStyles.field}>
        <label className={formStyles.label} htmlFor={`${id}-year`}>
          {ta('age.year')}
        </label>
        <select
          id={`${id}-year`}
          className={cn(formStyles.input, styles.select)}
          value={year}
          onChange={(event) => {
            setYear(event.target.value);
          }}
        >
          <option value="">{ta('age.year.choose')}</option>
          {years.map((y) => (
            <option key={y} value={String(y)}>
              {y}
            </option>
          ))}
        </select>
      </div>
      {error ? (
        <p role="alert" className={cn(formStyles.message, formStyles.error)}>
          {error}
        </p>
      ) : null}
      <div className="mt-auto">
        <Button
          type="submit"
          variant="primary"
          size="lg"
          block
          disabled={busy || country === '' || year === ''}
          aria-busy={busy}
        >
          {busy ? ta('age.going') : ta('age.continue')}
        </Button>
      </div>
    </form>
  );
}
