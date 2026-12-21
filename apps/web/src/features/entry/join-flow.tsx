'use client';

import { RoomCode, type AvatarId, type CommandError, type Referral } from '@quizcrown/contracts';
import { CircleAlert, QrCode } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import formStyles from '@/components/ui/form.module.css';
import { ScreenHeader } from '@/components/ui/screen-header';
import { t } from '@/copy';
import { cn } from '@/lib/cn';
import { preloadWhenIdle } from '@/lib/preload';
import { joinRoomAction, peekRoomAction } from './actions';
import { CodeField } from './code-field';
import { errorText } from './error-text';
import { pickAvatar } from './pick-avatar';
import { PlayerSetup, type PlayerChoice } from './player-setup';
import { saveLastRoom } from './last-room';
import { loadProfile, saveProfile } from './profile';

const NAME_ERRORS: readonly CommandError[] = ['join.nickname.rejected', 'setup.player.nameTaken'];

type Step =
  { at: 'code' } | { at: 'setup'; code: RoomCode; taken: AvatarId[]; suggested: AvatarId | null };

/** Screens 2 and 3: a code, then a name and a avatar, then the lobby. */
export function JoinFlow({ initialCode, via }: { initialCode: string; via?: Referral }) {
  const router = useRouter();
  const messageId = useId();
  const [step, setStep] = useState<Step>({ at: 'code' });
  const [code, setCode] = useState(initialCode);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);
  // Read in handlers only, never rendered, so it can't differ between server and browser.
  const [profile] = useState(() => (typeof window === 'undefined' ? null : loadProfile()));
  // Fetch Supabase once the page is idle, so the first tap doesn't wait for it.
  useEffect(() => preloadWhenIdle(() => import('@/lib/supabase-browser')), []);
  const autoCheckedRef = useRef(false);

  async function enter(room: RoomCode, choice: PlayerChoice) {
    const joined = await joinRoomAction({
      code: room,
      nickname: choice.nickname,
      avatar: { kind: 'preset', presetId: choice.avatar },
      // Only for the room the link was for: a code typed afterwards arrived another way.
      ...(via && room === initialCode ? { via } : {}),
    });
    if (!joined.ok) return joined.error;
    saveProfile(choice);
    saveLastRoom(joined.value.code);
    router.push(`/r/${joined.value.code}`);
    return null;
  }

  async function check(typed: string) {
    setBusy(true);
    setError(null);
    try {
      // Supabase loads here, on the first tap, not with the page (bundle budget).
      const { ensureSignedIn } = await import('@/lib/supabase-browser');
      await ensureSignedIn();
      const peek = await peekRoomAction({ code: typed });
      if (!peek.ok) {
        setError(peek.error);
        return;
      }
      // Already in this room on this device: straight back in.
      if (peek.value.you) {
        setError(await enter(peek.value.code, peek.value.you));
        return;
      }
      setStep({
        at: 'setup',
        code: peek.value.code,
        taken: peek.value.taken,
        suggested: pickAvatar(peek.value.taken, profile?.avatar ?? null),
      });
    } catch {
      setError('state.error.title');
    } finally {
      setBusy(false);
    }
  }

  async function join(choice: PlayerChoice) {
    if (step.at !== 'setup') return;
    setBusy(true);
    setError(null);
    try {
      const failed = await enter(step.code, choice);
      if (failed === 'setup.player.taken') {
        // Someone took that avatar a moment ago: refresh which ones are free.
        const peek = await peekRoomAction({ code: step.code });
        if (peek.ok)
          setStep({
            ...step,
            taken: peek.value.taken,
            suggested: pickAvatar(peek.value.taken, choice.avatar),
          });
      }
      if (failed?.startsWith('join.error') || failed === 'state.removed.title')
        setStep({ at: 'code' });
      setError(failed);
    } catch {
      setError('state.error.title');
    } finally {
      setBusy(false);
    }
  }

  // An invite link or QR code (/join/K7RX4M) arrives with the code: check it straight away.
  useEffect(() => {
    if (autoCheckedRef.current || !RoomCode.safeParse(initialCode).success) return;
    autoCheckedRef.current = true;
    void check(initialCode);
    // eslint-disable-next-line @eslint-react/exhaustive-deps, react-hooks/exhaustive-deps -- once, on arrival
  }, []);

  if (step.at === 'setup') {
    return (
      <PlayerSetup
        key={step.taken.join()}
        title={t('setup.player.title', { code: step.code })}
        submitLabel={t('setup.player.submit')}
        initial={{ nickname: profile?.nickname ?? '', avatar: step.suggested }}
        taken={step.taken}
        busy={busy}
        error={
          error
            ? { about: NAME_ERRORS.includes(error) ? 'name' : 'other', text: errorText(error) }
            : null
        }
        onBack={() => {
          setError(null);
          setStep({ at: 'code' });
        }}
        onSubmit={(choice) => void join(choice)}
      />
    );
  }

  return (
    <form
      className="flex flex-1 flex-col gap-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (code.length === 6) void check(code);
      }}
    >
      <ScreenHeader title={t('join.title')} back="/" />
      <div className="mt-8 grid gap-2">
        <h2 className="type-display-m text-balance">{t('join.heading')}</h2>
        <p className="text-text-secondary">{t('join.lead')}</p>
      </div>
      <CodeField
        value={code}
        invalid={error !== null}
        describedBy={messageId}
        onChange={(next) => {
          setCode(next);
          setError(null);
        }}
        onComplete={(full) => void check(full)}
      />
      <p
        id={messageId}
        className={cn(formStyles.message, error && formStyles.error)}
        role={error ? 'alert' : undefined}
      >
        {error ? <CircleAlert aria-hidden="true" /> : <QrCode aria-hidden="true" />}
        {error ? errorText(error) : t('join.qrHint')}
      </p>
      <div className="mt-auto">
        <Button type="submit" size="lg" block disabled={busy || code.length < 6} aria-busy={busy}>
          {error ? t('common.tryAgain') : t('join.submit')}
        </Button>
      </div>
    </form>
  );
}
