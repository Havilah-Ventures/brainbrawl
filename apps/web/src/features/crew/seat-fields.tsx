'use client';

import type { AvatarId } from '@quizcrown/contracts';
import { CircleAlert } from 'lucide-react';
import { useId } from 'react';
import formStyles from '@/components/ui/form.module.css';
import { t } from '@/copy';
import { AvatarPicker } from '@/features/entry/avatar-picker';
import { cn } from '@/lib/cn';
import { NICKNAME_MAX, lengthOf } from '@/lib/nickname';

/**
 * A crew seat: the name and avatar a member plays under in the crew (design guide §20, C2 and C4).
 * Nothing else is asked (ADR-0009). Avatars are never locked here: names, not avatars, are unique
 * in a crew.
 */
export function SeatFields({
  label,
  nickname,
  avatar,
  message,
  onNickname,
  onAvatar,
}: {
  label: string;
  nickname: string;
  avatar: AvatarId | null;
  /** A message about the name, shown under it. */
  message: string | null;
  onNickname: (value: string) => void;
  onAvatar: (value: AvatarId) => void;
}) {
  const nameId = useId();
  const messageId = useId();
  return (
    <>
      <div className={formStyles.field}>
        <label className={formStyles.label} htmlFor={nameId}>
          {label}
          <span className={formStyles.count} aria-hidden="true">
            {t('join.nickname.count', { n: lengthOf(nickname), max: NICKNAME_MAX })}
          </span>
        </label>
        <input
          id={nameId}
          className={formStyles.input}
          value={nickname}
          maxLength={NICKNAME_MAX + 4}
          autoComplete="nickname"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={message !== null}
          aria-describedby={messageId}
          onChange={(event) => {
            onNickname(event.target.value);
          }}
        />
        <p
          id={messageId}
          className={cn(formStyles.message, message && formStyles.error)}
          role={message ? 'alert' : undefined}
        >
          {message ? <CircleAlert aria-hidden="true" /> : null}
          {message ?? t('join.nickname.hint')}
        </p>
      </div>
      <AvatarPicker value={avatar} taken={[]} onChange={onAvatar} />
    </>
  );
}

/** Which field a failed seat command is about. */
export function aboutName(error: string): boolean {
  return error === 'join.nickname.rejected' || error === 'crew.join.nameTaken';
}
