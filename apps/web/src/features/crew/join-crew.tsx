'use client';

import type { AvatarId, CommandError } from '@quizcrown/contracts';
import {
  CREW_CODE_LENGTH,
  isCrewCode,
  normaliseCrewCodeInput,
} from '@quizcrown/contracts/crew-code';
import { CircleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import formStyles from '@/components/ui/form.module.css';
import { ScreenHeader } from '@/components/ui/screen-header';
import { tc } from '@/copy/crew';
import { errorText } from '@/features/entry/error-text';
import { pickAvatar } from '@/features/entry/pick-avatar';
import { loadProfile, saveProfile } from '@/features/entry/profile';
import { cn } from '@/lib/cn';
import { joinCrewAction, previewCrewAction } from './actions';
import { CrewAvatar } from './parts';
import { aboutName, SeatFields } from './seat-fields';
import styles from './crew.module.css';

interface Preview {
  crewId: string;
  name: string;
  members: number;
  holder: { nickname: string; avatar: AvatarId } | null;
  isMember: boolean;
}

/**
 * C4 · Join a crew (design guide §20): from the invite link or a typed 8-character code. The crew,
 * its holder and its size first; then the name and avatar this member plays under. No sign-up.
 */
export function JoinCrew({ initialCode }: { initialCode: string }) {
  const router = useRouter();
  const codeId = useId();
  const [code, setCode] = useState(initialCode);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState<AvatarId | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);
  const checkedRef = useRef(false);

  async function find(typed: string) {
    setBusy(true);
    setError(null);
    try {
      // Supabase loads here, on the first tap, not with the page (bundle budget). A phone that has
      // never played signs in as a guest, so the limit on tries counts per phone.
      const { ensureSignedIn } = await import('@/lib/supabase-browser');
      await ensureSignedIn();
      const found = await previewCrewAction({ code: typed });
      if (!found.ok) {
        setError(found.error);
        return;
      }
      const profile = loadProfile();
      setNickname(profile?.nickname ?? '');
      setAvatar(pickAvatar([], profile?.avatar ?? null));
      setPreview(found.value);
    } catch {
      setError('state.error.title');
    } finally {
      setBusy(false);
    }
  }

  // From an invite link, the code is known: look the crew up at once.
  useEffect(() => {
    if (checkedRef.current || !isCrewCode(initialCode)) return;
    checkedRef.current = true;
    void find(initialCode);
  }, [initialCode]);

  async function join() {
    if (!avatar || !preview) return;
    setBusy(true);
    setError(null);
    const joined = await joinCrewAction({
      code,
      nickname,
      avatar: { kind: 'preset', presetId: avatar },
    });
    if (!joined.ok) {
      setBusy(false);
      setError(joined.error);
      return;
    }
    saveProfile({ nickname: nickname.trim(), avatar });
    router.push(`/c/${joined.value.crewId}`);
  }

  if (!preview) {
    return (
      <form
        className="flex flex-1 flex-col gap-4"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (isCrewCode(code)) void find(code);
          else setError('crew.join.wrong');
        }}
      >
        <ScreenHeader title={tc('crew.join.title')} back="/" />
        <div className={formStyles.field}>
          <label className={formStyles.label} htmlFor={codeId}>
            {tc('crew.join.code')}
          </label>
          <input
            id={codeId}
            className={cn(formStyles.input, styles.codeInput)}
            value={code}
            maxLength={CREW_CODE_LENGTH + 4}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="go"
            aria-invalid={error !== null}
            aria-describedby={`${codeId}-m`}
            onChange={(event) => {
              setCode(normaliseCrewCodeInput(event.target.value));
              setError(null);
            }}
          />
          <p
            id={`${codeId}-m`}
            className={cn(formStyles.message, error && formStyles.error)}
            role={error ? 'alert' : undefined}
          >
            {error ? <CircleAlert aria-hidden="true" /> : null}
            {error ? errorText(error) : tc('crew.join.codeHint')}
          </p>
        </div>
        <div className="mt-auto grid gap-3">
          <Button
            type="submit"
            size="lg"
            block
            disabled={busy || code.length < CREW_CODE_LENGTH}
            aria-busy={busy}
          >
            {tc('crew.join.find')}
          </Button>
          <Link className={styles.link} href="/c/new">
            {tc('crew.join.own')}
          </Link>
        </div>
      </form>
    );
  }

  const card = (
    <section className={cn(styles.card, styles.gold)} aria-labelledby="crew-name">
      <div className={styles.holder}>
        {preview.holder ? <CrewAvatar avatar={preview.holder.avatar} size={56} crowned /> : null}
        <div className={preview.holder ? undefined : 'col-span-2'}>
          <h2 id="crew-name" className={styles.holderName}>
            {preview.name}
          </h2>
          <p className={styles.muted}>
            {preview.holder
              ? tc('crew.join.holds', { holder: preview.holder.nickname })
              : tc('crew.join.noCrown')}
            {' · '}
            {preview.members === 1
              ? tc('crew.join.memberOne')
              : tc('crew.join.members', { n: preview.members })}
          </p>
        </div>
      </div>
    </section>
  );

  if (preview.isMember) {
    return (
      <div className="flex flex-1 flex-col gap-4">
        <ScreenHeader title={tc('crew.join.title')} back="/" />
        {card}
        <p className={styles.lead}>{tc('crew.join.already')}</p>
        <div className="mt-auto">
          <Button asChild size="lg" block>
            <Link href={`/c/${preview.crewId}`}>{tc('crew.join.open')}</Link>
          </Button>
        </div>
      </div>
    );
  }

  const seatError = error && aboutName(error) ? errorText(error) : null;
  return (
    <form
      className="flex flex-1 flex-col gap-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void join();
      }}
    >
      <ScreenHeader title={tc('crew.join.title')} back="/" />
      {card}
      <SeatFields
        label={tc('crew.join.name')}
        nickname={nickname}
        avatar={avatar}
        message={seatError}
        onNickname={(value) => {
          setNickname(value);
          setError(null);
        }}
        onAvatar={setAvatar}
      />
      <div className="mt-auto grid gap-3">
        {error && !seatError ? (
          <p className={cn(formStyles.message, formStyles.error)} role="alert">
            <CircleAlert aria-hidden="true" />
            {errorText(error)}
          </p>
        ) : null}
        <Button
          type="submit"
          size="lg"
          block
          disabled={busy || !avatar || nickname.trim() === ''}
          aria-busy={busy}
        >
          {busy ? tc('crew.join.going') : tc('crew.join.go')}
        </Button>
        <p className="type-caption text-center text-text-muted">{tc('crew.join.privacy')}</p>
      </div>
    </form>
  );
}
