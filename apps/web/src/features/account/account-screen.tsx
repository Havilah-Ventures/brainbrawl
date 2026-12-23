'use client';

import { Smartphone } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { AvatarPortrait } from '@/components/brand/avatar-portrait';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ScreenHeader } from '@/components/ui/screen-header';
import { t } from '@/copy';
import { errorText } from '@/features/entry/error-text';
import { loadProfile } from '@/features/entry/profile';
import { bestSolo } from '@/features/solo/storage';
import { formatPoints } from '@/lib/format';
import { useMounted } from '@/lib/use-mounted';
import { startMoveAction } from './actions';
import styles from './account.module.css';
import { MovePanel } from './move-panel';
import { loadPendingMove, savePendingMove } from './storage';

interface AccountScreenProps {
  /** From the server; null when this phone has never played. */
  streak: { current: number; best: number } | null;
}

/** A2 · Your progress (design guide §19): what this phone holds, and moving it to a new one. */
export function AccountScreen({ streak }: AccountScreenProps) {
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
    streak && streak.current > 0 ? t('account.fact.streak', { n: streak.current }) : null,
    streak && streak.best > 0 ? t('account.fact.best', { n: streak.best }) : null,
    solo !== null ? t('account.fact.solo', { points: formatPoints(solo) }) : null,
  ].filter((fact): fact is string => fact !== null);

  return (
    <div className="flex flex-1 flex-col gap-4">
      <ScreenHeader title={t('account.title')} back="/" />
      <section className={styles.card} aria-labelledby="me">
        <div className={styles.me}>
          <AvatarPortrait id={profile?.avatar ?? 'pip'} size={56} decorative />
          <div>
            <h2 id="me" className={styles.name}>
              {profile?.nickname ?? t('account.you')}
            </h2>
            <p className={styles.muted}>{t('account.guest')}</p>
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
          <p className={styles.muted}>{t('account.fact.none')}</p>
        )}
        <p className={styles.muted}>{t('account.lives')}</p>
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
          {t('move.start')}
        </Button>
        <Link className={styles.link} href="/move">
          {t('move.have')}
        </Link>
      </section>
      <p className={styles.note}>{t('account.guestNote')}</p>
      <ConfirmDialog
        open={confirming}
        title={t('move.confirm.title')}
        body={t('move.confirm.body')}
        cancelLabel={t('move.confirm.later')}
        confirmLabel={t('move.confirm.go')}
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
