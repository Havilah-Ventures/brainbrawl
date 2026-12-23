'use client';

import type { CommandError } from '@quizcrown/contracts';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import formStyles from '@/components/ui/form.module.css';
import { ScreenHeader } from '@/components/ui/screen-header';
import { tc } from '@/copy/crew';
import { errorText } from '@/features/entry/error-text';
import { cn } from '@/lib/cn';
import { redeemRejoinAction } from './actions';
import styles from './crew.module.css';

/**
 * A rejoin link (design guide §20, C6): the owner sent it to put a member's seat on a new phone.
 * The secret is after the #, so it reaches the server only in the request that uses it.
 */
export function Rejoin() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);

  async function take() {
    setBusy(true);
    setError(null);
    const { ensureSignedIn } = await import('@/lib/supabase-browser');
    await ensureSignedIn();
    const result = await redeemRejoinAction({ token: window.location.hash.slice(1) });
    if (!result.ok) {
      setBusy(false);
      setError(result.error);
      return;
    }
    router.replace(`/c/${result.value.crewId}`);
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      <ScreenHeader title={tc('crew.rejoin.title')} back="/" />
      <p className={styles.lead}>{tc('crew.rejoin.lead')}</p>
      {error ? (
        <p className={cn(formStyles.message, formStyles.error)} role="alert">
          {errorText(error)}
        </p>
      ) : null}
      <div className="mt-auto">
        <Button
          type="button"
          size="lg"
          block
          disabled={busy}
          aria-busy={busy}
          onClick={() => void take()}
        >
          {busy ? tc('crew.rejoin.going') : tc('crew.rejoin.go')}
        </Button>
      </div>
    </div>
  );
}
