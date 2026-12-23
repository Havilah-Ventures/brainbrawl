'use client';

import { type ReactNode, useId, useState } from 'react';
import { AvatarPortrait } from '@/components/brand/avatar-portrait';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import formStyles from '@/components/ui/form.module.css';
import { ScreenHeader } from '@/components/ui/screen-header';
import { t } from '@/copy';
import { ta } from '@/copy/account';
import { errorText } from '@/features/entry/error-text';
import { loadProfile } from '@/features/entry/profile';
import { cn } from '@/lib/cn';
import { useMounted } from '@/lib/use-mounted';
import { deleteAccountAction, renameAccountAction, signOutAction } from './actions';
import styles from './account.module.css';

interface SignedInProps {
  displayName: string;
  /** Shown only to its owner, on this page. */
  email: string | null;
  streak: { current: number; best: number } | null;
  /** Your crews (design guide §20), when crews are on. */
  crews?: ReactNode;
}

/** A6 · Your progress, signed in (design guide §19). */
export function SignedIn({ displayName, email, streak, crews }: SignedInProps) {
  const mounted = useMounted();
  const fieldId = useId();
  const [name, setName] = useState(displayName);
  const [draft, setDraft] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function rename() {
    if (draft === null) return;
    setBusy(true);
    setError(null);
    const result = await renameAccountAction({ displayName: draft });
    setBusy(false);
    if (!result.ok) {
      setError(errorText(result.error));
      return;
    }
    setName(result.value.displayName);
    setDraft(null);
  }

  async function leave(action: () => Promise<{ ok: boolean }>) {
    setBusy(true);
    const result = await action();
    if (!result.ok) {
      setBusy(false);
      setDeleting(false);
      setError(t('state.error.title'));
      return;
    }
    // A full load: this phone starts again as a new guest.
    window.location.replace('/');
  }

  const facts = [
    streak && streak.current > 0 ? ta('account.fact.streak', { n: streak.current }) : null,
    streak && streak.best > 0 ? ta('account.fact.best', { n: streak.best }) : null,
  ].filter((fact): fact is string => fact !== null);

  return (
    <div className="flex flex-1 flex-col gap-4">
      <ScreenHeader title={ta('account.title')} back="/" />
      <section className={styles.card} aria-labelledby="me">
        <div className={styles.me}>
          <AvatarPortrait
            id={(mounted ? loadProfile()?.avatar : undefined) ?? 'pip'}
            size={56}
            decorative
          />
          <div>
            <h2 id="me" className={styles.name}>
              {name}
            </h2>
            <p className={styles.muted}>
              {email ? ta('account.signedIn', { email }) : ta('account.signedInPlain')}
            </p>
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
        ) : null}
        <p className={styles.muted}>{ta('account.anywhere')}</p>
        {draft === null ? (
          <Button
            type="button"
            variant="secondary"
            block
            onClick={() => {
              setDraft(name);
              setError(null);
            }}
          >
            {ta('account.rename')}
          </Button>
        ) : (
          <form
            className={styles.form}
            onSubmit={(event) => {
              event.preventDefault();
              void rename();
            }}
          >
            <div className={formStyles.field}>
              <label className={formStyles.label} htmlFor={fieldId}>
                {ta('name.label')}
              </label>
              <input
                id={fieldId}
                className={formStyles.input}
                value={draft}
                maxLength={16}
                autoComplete="nickname"
                aria-invalid={error !== null}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setError(null);
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDraft(null);
                  setError(null);
                }}
              >
                {ta('account.rename.cancel')}
              </Button>
              <Button type="submit" variant="primary" disabled={busy || draft.trim().length < 2}>
                {ta('account.rename.save')}
              </Button>
            </div>
          </form>
        )}
        {error ? (
          <p role="alert" className={cn(formStyles.message, formStyles.error)}>
            {error}
          </p>
        ) : null}
        <Button
          type="button"
          variant="ghost"
          block
          disabled={busy}
          onClick={() => void leave(signOutAction)}
        >
          {ta('account.signOut')}
        </Button>
      </section>
      {crews}
      <button
        type="button"
        className={styles.danger}
        onClick={() => {
          setDeleting(true);
        }}
      >
        {ta('account.delete')}
      </button>
      <ConfirmDialog
        open={deleting}
        title={ta('account.delete.title')}
        body={ta('account.delete.body')}
        cancelLabel={ta('account.delete.keep')}
        confirmLabel={ta('account.delete.go')}
        busy={busy}
        onCancel={() => {
          if (!busy) setDeleting(false);
        }}
        onConfirm={() => void leave(deleteAccountAction)}
      />
    </div>
  );
}
