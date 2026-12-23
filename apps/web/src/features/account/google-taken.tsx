'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { ScreenHeader } from '@/components/ui/screen-header';
import { ta } from '@/copy/account';
import { errorText } from '@/features/entry/error-text';
import { signInToTakenAction } from './actions';
import styles from './account.module.css';

/** The Google account already belongs to another Quiz Crown account (design guide §19, A5). */
export function GoogleTaken() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setBusy(true);
    setError(null);
    const google = await signInToTakenAction();
    if (!google.ok) {
      setBusy(false);
      setError(errorText(google.error));
      return;
    }
    window.location.assign(google.value.url);
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <ScreenHeader title={ta('age.title')} back="/account" />
      <section className={styles.card} aria-labelledby="taken">
        <h2 id="taken" className={styles.title}>
          {ta('google.taken.title')}
        </h2>
        <p className={styles.muted}>{ta('google.taken.body')}</p>
        {error ? (
          <p role="alert" className={styles.muted}>
            {error}
          </p>
        ) : null}
        <Button type="button" variant="primary" block disabled={busy} onClick={() => void signIn()}>
          {ta('google.taken.go')}
        </Button>
        <Button asChild variant="ghost" block>
          <Link href="/account">{ta('google.taken.cancel')}</Link>
        </Button>
      </section>
    </div>
  );
}
