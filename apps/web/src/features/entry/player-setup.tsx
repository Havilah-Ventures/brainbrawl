'use client';

import type { BrawlerId } from '@brainbrawl/contracts';
import { CircleAlert } from 'lucide-react';
import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import formStyles from '@/components/ui/form.module.css';
import { ScreenHeader } from '@/components/ui/screen-header';
import { t } from '@/copy';
import { cn } from '@/lib/cn';
import { NICKNAME_MAX, lengthOf, shapeNickname } from '@/lib/nickname';
import { BrawlerPicker } from './brawler-picker';

export interface PlayerChoice {
  nickname: string;
  avatar: BrawlerId;
}

interface PlayerSetupProps {
  title: string;
  submitLabel: string;
  initial: { nickname: string; avatar: BrawlerId | null };
  taken: readonly BrawlerId[];
  busy: boolean;
  /** A message about the name (shown under it) or anything else (shown above the button). */
  error: { about: 'name' | 'other'; text: string } | null;
  onBack: string | (() => void);
  onSubmit: (choice: PlayerChoice) => void;
}

/** Screen 3: a name and a Brawler; nothing else is collected (ADR-0009). */
export function PlayerSetup({
  title,
  submitLabel,
  initial,
  taken,
  busy,
  error,
  onBack,
  onSubmit,
}: PlayerSetupProps) {
  const nameId = useId();
  const messageId = useId();
  const [nickname, setNickname] = useState(initial.nickname);
  const [avatar, setAvatar] = useState<BrawlerId | null>(initial.avatar);
  const [shapeError, setShapeError] = useState(false);

  const nameMessage = shapeError
    ? t('join.nickname.shape')
    : error?.about === 'name'
      ? error.text
      : null;

  return (
    <form
      className="flex flex-1 flex-col gap-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        const shaped = shapeNickname(nickname);
        setShapeError(!shaped.ok);
        if (shaped.ok && avatar) onSubmit({ nickname: shaped.nickname, avatar });
      }}
    >
      <ScreenHeader title={title} back={onBack} />

      <div className={formStyles.field}>
        <label className={formStyles.label} htmlFor={nameId}>
          {t('join.nickname.label')}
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
          enterKeyHint="done"
          aria-invalid={nameMessage !== null}
          aria-describedby={messageId}
          onChange={(event) => {
            setNickname(event.target.value);
            setShapeError(false);
          }}
        />
        <p
          id={messageId}
          className={cn(formStyles.message, nameMessage && formStyles.error)}
          role={nameMessage ? 'alert' : undefined}
        >
          {nameMessage ? <CircleAlert aria-hidden="true" /> : null}
          {nameMessage ?? t('join.nickname.hint')}
        </p>
      </div>

      <BrawlerPicker value={avatar} taken={taken} onChange={setAvatar} />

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
          disabled={busy || !avatar || nickname.trim() === ''}
          aria-busy={busy}
        >
          {submitLabel}
        </Button>
        <p className="type-caption text-center text-text-muted">{t('setup.player.privacy')}</p>
      </div>
    </form>
  );
}
