'use client';

import {
  isMoveCode,
  MOVE_CODE_LENGTH,
  normaliseMoveCodeInput,
} from '@quizcrown/contracts/move-code';
import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import formStyles from '@/components/ui/form.module.css';
import { ScreenHeader } from '@/components/ui/screen-header';
import { t } from '@/copy';
import { ta } from '@/copy/account';
import { errorText } from '@/features/entry/error-text';
import { cn } from '@/lib/cn';
import { useMounted } from '@/lib/use-mounted';
import { ownProgressAction, redeemMoveAction } from './actions';
import styles from './account.module.css';
import { clearPendingMove } from './storage';

/** A4 · I have a move code (design guide §19): this phone becomes the player who made the code. */
export function MoveHere() {
  const id = useId();
  const hintId = useId();
  const mounted = useMounted();
  // Null until the person types. The QR opens /move#CODE: the code stays in the page, never in a
  // request, and fills the field once the page has mounted.
  const [typed, setTyped] = useState<string | null>(null);
  const code = typed ?? (mounted ? normaliseMoveCodeInput(window.location.hash.slice(1)) : '');
  const [own, setOwn] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [welcome, setWelcome] = useState<string | null>(null);

  useEffect(() => {
    void ownProgressAction().then((progress) => {
      if (progress.ok) setOwn(progress.value.streak);
    });
  }, []);

  async function moveHere() {
    if (!isMoveCode(code)) {
      setError(t('move.here.wrong'));
      return;
    }
    setBusy(true);
    setError(null);
    // A phone that has never played signs in as a guest first, so the limit on tries counts per
    // phone; the guest is replaced as soon as the move works. The sign-in code loads only now, so
    // the page arrives light, and it must not refresh the session it's about to replace.
    const { browserClient, ensureSignedIn } = await import('@/lib/supabase-browser');
    await ensureSignedIn();
    await browserClient().auth.stopAutoRefresh();
    const result = await redeemMoveAction({ code });
    setBusy(false);
    if (!result.ok) {
      void browserClient().auth.startAutoRefresh();
      setError(errorText(result.error));
      return;
    }
    clearPendingMove();
    const { name, streak } = result.value;
    setWelcome(
      name !== null && streak > 0
        ? ta('move.here.welcome', { name, n: streak })
        : name !== null
          ? ta('move.here.welcomeNoStreak', { name })
          : streak > 0
            ? ta('move.here.welcomeStreak', { n: streak })
            : ta('move.here.welcomePlain'),
    );
  }

  if (welcome) {
    return (
      <div className="flex flex-1 flex-col gap-4">
        <ScreenHeader title={ta('move.here.title')} back="/" />
        <p role="status" className="type-body">
          {welcome}
        </p>
        <Button
          type="button"
          variant="primary"
          block
          onClick={() => {
            // A full load, so the new session is the one every screen reads.
            window.location.replace('/');
          }}
        >
          {ta('move.here.home')}
        </Button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-1 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void moveHere();
      }}
    >
      <ScreenHeader title={ta('move.here.title')} back="/account" />
      <div className={formStyles.field}>
        <label className={formStyles.label} htmlFor={id}>
          {ta('move.here.label')}
        </label>
        <input
          id={id}
          className={cn(formStyles.input, styles.input)}
          value={code}
          onChange={(event) => {
            setTyped(normaliseMoveCodeInput(event.target.value));
            setError(null);
          }}
          maxLength={MOVE_CODE_LENGTH + 4}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="characters"
          spellCheck={false}
          enterKeyHint="go"
          aria-invalid={error !== null}
          aria-describedby={hintId}
        />
        <p
          id={hintId}
          className={cn(formStyles.message, error && formStyles.error)}
          role={error ? 'alert' : undefined}
        >
          {error ?? ta('move.here.hint')}
        </p>
      </div>
      {own > 0 ? <p className={styles.notice}>{ta('move.here.replace', { n: own })}</p> : null}
      <div className="mt-auto">
        <Button
          type="submit"
          variant="primary"
          size="lg"
          block
          disabled={busy || code.length < MOVE_CODE_LENGTH}
          aria-busy={busy}
        >
          {busy ? ta('move.here.moving') : ta('move.here.go')}
        </Button>
      </div>
    </form>
  );
}
