'use client';

import { useRouter } from 'next/navigation';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import formStyles from '@/components/ui/form.module.css';
import { ScreenHeader } from '@/components/ui/screen-header';
import { ta } from '@/copy/account';
import { errorText } from '@/features/entry/error-text';
import { cn } from '@/lib/cn';
import { createAccountAction } from './actions';

/** After Google (design guide §19): the display name, checked like nicknames, makes the account. */
export function NameStep({ suggestion }: { suggestion: string }) {
  const id = useId();
  const router = useRouter();
  const hintId = useId();
  const [name, setName] = useState(suggestion);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function done() {
    setBusy(true);
    setError(null);
    const result = await createAccountAction({ displayName: name });
    if (!result.ok) {
      setBusy(false);
      if (result.error === 'signin.again') {
        router.replace('/account/sign-in?again=1');
        return;
      }
      setError(errorText(result.error));
      return;
    }
    router.replace(result.value.next);
  }

  return (
    <form
      className="flex flex-1 flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void done();
      }}
    >
      <ScreenHeader title={ta('name.title')} back="/account" />
      <p className="type-body">{ta('name.lead')}</p>
      <div className={formStyles.field}>
        <label className={formStyles.label} htmlFor={id}>
          {ta('name.label')}
        </label>
        <input
          id={id}
          className={formStyles.input}
          value={name}
          maxLength={16}
          autoComplete="nickname"
          aria-invalid={error !== null}
          aria-describedby={hintId}
          onChange={(event) => {
            setName(event.target.value);
            setError(null);
          }}
        />
        <p
          id={hintId}
          className={cn(formStyles.message, error && formStyles.error)}
          role={error ? 'alert' : undefined}
        >
          {error ?? ta('name.hint')}
        </p>
      </div>
      <div className="mt-auto">
        <Button
          type="submit"
          variant="primary"
          size="lg"
          block
          disabled={busy || name.trim().length < 2}
          aria-busy={busy}
        >
          {ta('name.done')}
        </Button>
      </div>
    </form>
  );
}
