'use client';

import type { AvatarId } from '@quizcrown/contracts';
import { CircleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import formStyles from '@/components/ui/form.module.css';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Segmented } from '@/components/ui/segmented';
import { t } from '@/copy';
import { tc } from '@/copy/crew';
import { errorText } from '@/features/entry/error-text';
import { pickAvatar } from '@/features/entry/pick-avatar';
import { loadProfile } from '@/features/entry/profile';
import { cn } from '@/lib/cn';
import { useMounted } from '@/lib/use-mounted';
import { createCrewAction } from './actions';
import { aboutName, SeatFields } from './seat-fields';
import styles from './crew.module.css';

/** Keep this group? (C3): the room a crew is started from, and its code to go back to. */
export interface FromRoom {
  roomId: string;
  code: string;
}

// Kept for the trip through sign-in, which comes back to /c/new without the address's room.
const FROM_ROOM_KEY = 'qc.crewFromRoom';

function keptRoom(): FromRoom | null {
  try {
    const raw = window.sessionStorage.getItem(FROM_ROOM_KEY);
    const parsed: unknown = raw === null ? null : JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'roomId' in parsed &&
      'code' in parsed &&
      typeof parsed.roomId === 'string' &&
      typeof parsed.code === 'string'
    ) {
      return { roomId: parsed.roomId, code: parsed.code };
    }
  } catch {
    // Storage can hold anything, or be off.
  }
  return null;
}

function keepRoom(room: FromRoom | null) {
  try {
    if (room) window.sessionStorage.setItem(FROM_ROOM_KEY, JSON.stringify(room));
    else window.sessionStorage.removeItem(FROM_ROOM_KEY);
  } catch {
    // A convenience only.
  }
}

const DEADLINES = [7, 14] as const;

/** C2 · Start a crew (design guide §20): a name, the defence deadline and the owner's seat. */
export function NewCrew({
  displayName,
  fromRoom = null,
}: {
  displayName: string;
  fromRoom?: FromRoom | null;
}) {
  const router = useRouter();
  const nameId = useId();
  const [name, setName] = useState('');
  const [deadline, setDeadline] = useState<7 | 14>(7);
  const mounted = useMounted();
  // The seat starts as the name and avatar this phone last played as, once the page has mounted.
  const [profile] = useState(() => (typeof window === 'undefined' ? null : loadProfile()));
  const [fallbackAvatar] = useState(() => pickAvatar([], null));
  const [typedName, setTypedName] = useState<string | null>(null);
  const [chosen, setChosen] = useState<AvatarId | null>(null);
  const nickname = typedName ?? (mounted ? (profile?.nickname ?? displayName) : displayName);
  const avatar = chosen ?? (mounted ? (profile?.avatar ?? fallbackAvatar) : null);
  const [room] = useState(() =>
    typeof window === 'undefined' ? fromRoom : (fromRoom ?? keptRoom()),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ about: 'crew' | 'seat' | 'other'; text: string } | null>(
    null,
  );

  async function start() {
    if (!avatar) return;
    setBusy(true);
    setError(null);
    const result = await createCrewAction({
      name,
      deadlineDays: deadline,
      nickname,
      avatar: { kind: 'preset', presetId: avatar },
      ...(room ? { roomId: room.roomId } : {}),
    });
    if (!result.ok) {
      setBusy(false);
      const about =
        result.error === 'name.rejected' ? 'crew' : aboutName(result.error) ? 'seat' : 'other';
      setError({ about, text: errorText(result.error) });
      return;
    }
    keepRoom(null);
    // From a game's results: back to the room, where everyone is now offered to join (C3).
    router.push(room ? `/r/${room.code}` : `/c/${result.value.crewId}?invite=1`);
  }

  const crewMessage = error?.about === 'crew' ? error.text : null;
  return (
    <form
      className="flex flex-1 flex-col gap-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void start();
      }}
    >
      <ScreenHeader title={tc('crew.new.title')} back="/account" />
      <p className={styles.lead}>{tc('crew.new.lead')}</p>

      <div className={formStyles.field}>
        <label className={formStyles.label} htmlFor={nameId}>
          {tc('crew.new.name')}
        </label>
        <input
          id={nameId}
          className={formStyles.input}
          value={name}
          maxLength={28}
          autoComplete="off"
          aria-invalid={crewMessage !== null}
          aria-describedby={`${nameId}-m`}
          onChange={(event) => {
            setName(event.target.value);
            if (error?.about === 'crew') setError(null);
          }}
        />
        <p
          id={`${nameId}-m`}
          className={cn(formStyles.message, crewMessage && formStyles.error)}
          role={crewMessage ? 'alert' : undefined}
        >
          {crewMessage ? <CircleAlert aria-hidden="true" /> : null}
          {crewMessage ?? tc('crew.new.nameHint')}
        </p>
      </div>

      <Segmented
        label={tc('crew.new.deadline')}
        options={DEADLINES.map((n) => ({ value: n, label: tc('crew.new.days', { n }) }))}
        value={deadline}
        onChange={setDeadline}
      />

      <h2 className={styles.sectionTitle}>{tc('crew.new.seat')}</h2>
      <SeatFields
        label={t('join.nickname.label')}
        nickname={nickname}
        avatar={avatar}
        message={error?.about === 'seat' ? error.text : null}
        onNickname={(value) => {
          setTypedName(value);
          if (error?.about === 'seat') setError(null);
        }}
        onAvatar={setChosen}
      />

      <div className="mt-auto grid gap-3">
        {error?.about === 'other' ? (
          <p className={cn(formStyles.message, formStyles.error)} role="alert">
            <CircleAlert aria-hidden="true" />
            {error.text}
          </p>
        ) : null}
        <Button
          type="submit"
          size="lg"
          block
          disabled={busy || !avatar || name.trim().length < 2 || nickname.trim() === ''}
          aria-busy={busy}
        >
          {busy ? tc('crew.new.going') : tc('crew.new.go')}
        </Button>
      </div>
    </form>
  );
}

/** C2 for someone who can't start a crew yet: sign in first, or ask an adult. */
export function NewCrewBlocked({
  reason,
  fromRoom = null,
}: {
  reason: 'signIn' | 'young' | 'unavailable';
  fromRoom?: FromRoom | null;
}) {
  // Signing in leaves this page: keep the room for when it comes back.
  useEffect(() => {
    if (fromRoom) keepRoom(fromRoom);
  }, [fromRoom]);
  return (
    <div className="flex flex-1 flex-col gap-4">
      <ScreenHeader title={tc('crew.new.title')} back="/account" />
      <p className={styles.lead}>{tc('crew.new.lead')}</p>
      {reason === 'young' ? (
        <p className={styles.notice}>{t('crew.error.young')}</p>
      ) : (
        <p className={styles.notice}>{tc('crew.new.signIn')}</p>
      )}
      {reason === 'signIn' ? (
        <div className="mt-auto">
          <Button asChild size="lg" block>
            <Link href="/account/sign-in?for=crew">{tc('crew.new.signInGo')}</Link>
          </Button>
        </div>
      ) : null}
    </div>
  );
}
