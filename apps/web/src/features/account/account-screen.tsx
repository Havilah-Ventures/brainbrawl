'use client';

import { Smartphone } from 'lucide-react';
import Link from 'next/link';
import { type ReactNode, useState } from 'react';
import { AvatarPortrait } from '@/components/brand/avatar-portrait';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ScreenHeader } from '@/components/ui/screen-header';
import { t } from '@/copy';
import { ta } from '@/copy/account';
import { errorText } from '@/features/entry/error-text';
import { loadProfile } from '@/features/entry/profile';
import { bestSolo } from '@/features/solo/storage';
import { formatPoints } from '@/lib/format';
import { useMounted } from '@/lib/use-mounted';
import { startMoveAction } from './actions';
import styles from './account.module.css';
import { GoogleButton } from './google-button';
import { MovePanel } from './move-panel';
import { loadPendingMove, savePendingMove } from './storage';

interface AccountScreenProps {
  /** From the server; null when this phone has never played. */
  streak: { current: number; best: number } | null;
  /** Google sign-in is switched on (ADR-0036). */
  google: boolean;
  /** Back from Google without signing in. */
  signInFailed: boolean;
  /** Your crews (design guide §20), when crews are on. */
  crews?: ReactNode;
}

/** A2 · Your progress (design guide §19): what this phone holds, and moving it to a new one. */
export function AccountScreen({ streak, google, signInFailed, crews }: AccountScreenProps) {
  const mounted = useMounted();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    setBusy(true);
    setError(null);
    // The session is about to be handed over: a client still running from another screen must not
    // refresh it meanwhile. Loaded only now, so this page arrives without it.
    const { browserClient } = await import('@/lib/supabase-browser');
    await browserClient().auth.stopAutoRefresh();
    const result = await startMoveAction();
    if (!result.ok) {
      setBusy(false);
      setConfirming(false);
      setError(errorText(result.error));
      void browserClient().auth.startAutoRefresh();
      return;
    }
    savePendingMove(result.value);
    // Reload, so nothing in memory still holds the session this phone handed over.
    window.location.replace('/account');
  }

  // This phone's own storage: read once mounted, so the server and the browser render alike.
  if (!mounted) return null;
  const pending = loadPendingMove();
  if (pending) return <MovePanel move={pending} />;
  const profile = loadProfile();
  const solo = bestSolo();

  const facts = [
    streak && streak.current > 0 ? ta('account.fact.streak', { n: streak.current }) : null,
    streak && streak.best > 0 ? ta('account.fact.best', { n: streak.best }) : null,
    solo !== null ? ta('account.fact.solo', { points: formatPoints(solo) }) : null,
  ].filter((fact): fact is string => fact !== null);

  return (
    <div className="flex flex-1 flex-col gap-4">
      <ScreenHeader title={ta('account.title')} back="/" />
      <section className={styles.card} aria-labelledby="me">
        <div className={styles.me}>
          <AvatarPortrait id={profile?.avatar ?? 'pip'} size={56} decorative />
          <div>
            <h2 id="me" className={styles.name}>
              {profile?.nickname ?? ta('account.you')}
            </h2>
            <p className={styles.muted}>{ta('account.guest')}</p>
          </div>
        </div>
        {facts.length > 0 ? (
          <ul className={styles.facts}>
            {facts.map((fact) => (
              <li key={fact} className={styles.fact}>
                {fact}
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.muted}>{ta('account.fact.none')}</p>
        )}
        <p className={styles.muted}>{ta('account.lives')}</p>
        {error ? (
          <p role="alert" className={styles.muted}>
            {error}
          </p>
        ) : null}
        <Button
          type="button"
          variant="secondary"
          block
          onClick={() => {
            setConfirming(true);
          }}
        >
          <Smartphone aria-hidden="true" />
          {ta('move.start')}
        </Button>
        <Link className={styles.link} href="/move">
          {ta('move.have')}
        </Link>
      </section>
      {crews}
      {google ? (
        <section className={styles.card} aria-labelledby="keep">
          <h2 id="keep" className={styles.title}>
            {ta('account.keep.title')}
          </h2>
          <p className={styles.muted}>{ta('account.keep.body')}</p>
          {signInFailed ? (
            <p role="alert" className={styles.muted}>
              {t('signin.failed')}
            </p>
          ) : null}
          <GoogleButton href="/account/sign-in" />
        </section>
      ) : null}
      <p className={styles.note}>{ta('account.guestNote')}</p>
      <ConfirmDialog
        open={confirming}
        title={ta('move.confirm.title')}
        body={ta('move.confirm.body')}
        cancelLabel={ta('move.confirm.later')}
        confirmLabel={ta('move.confirm.go')}
        confirmVariant="primary"
        busy={busy}
        onCancel={() => {
          if (!busy) setConfirming(false);
        }}
        onConfirm={() => void start()}
      />
    </div>
  );
}
