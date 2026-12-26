'use client';

import type { GameDifficulty, GamePace, GameSettings } from '@quizcrown/contracts';
import { estimateMinutes } from '@quizcrown/game-engine/display';
import { Check, CircleAlert, Clock } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Button } from '@/components/ui/button';
import formStyles from '@/components/ui/form.module.css';
import { ScreenHeader } from '@/components/ui/screen-header';
import { Segmented } from '@/components/ui/segmented';
import { SwitchRow } from '@/components/ui/switch-row';
import { t } from '@/copy';
import { cn } from '@/lib/cn';
import { sceneOf } from '@/lib/scenes';
import type { SettingsOptions } from '@/server/ruleset';
import { CATEGORIES, toggleCategory } from './categories';
import styles from './host.module.css';

interface HostSetupProps {
  options: SettingsOptions;
  value: GameSettings;
  onChange: (settings: GameSettings) => void;
  busy: boolean;
  error: string | null;
  onBack: () => void;
  onSubmit: () => void;
  /** "Open the room" when creating; "Save settings" when editing from the lobby. */
  submitLabel?: string;
  /** "Your solo game" for solo (design guide §17, S2). */
  title?: string;
  /** Above the settings: the crown choice for a crew member (design guide §20, C7). */
  top?: ReactNode;
}

const DIFFICULTIES: readonly GameDifficulty[] = ['easy', 'mixed', 'hard'];
const PACES: readonly GamePace[] = ['quick', 'relaxed'];

/** Screen 4: pick the game in seconds, or accept the defaults and go. */
export function HostSetup({
  options,
  value,
  onChange,
  busy,
  error,
  onBack,
  onSubmit,
  submitLabel = t('setup.host.submit'),
  title = t('setup.host.title'),
  top,
}: HostSetupProps) {
  const [minOne, setMinOne] = useState(false);
  const allSelected = value.categories.length === CATEGORIES.length;

  return (
    <form
      className="flex flex-1 flex-col gap-5"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <ScreenHeader title={title} back={onBack} />
      {top}

      <section className="grid gap-3" aria-labelledby="categories-label">
        <h2 id="categories-label" className={formStyles.sectionLabel}>
          {t('setup.host.categories')}
          <b>{t('setup.host.selected', { n: value.categories.length })}</b>
        </h2>
        <ul className={styles.chips}>
          {CATEGORIES.map(({ id, label, icon: Icon }) => (
            <li key={id}>
              <button
                type="button"
                className={styles.chip}
                aria-pressed={value.categories.includes(id)}
                onClick={() => {
                  const next = toggleCategory(value.categories, id);
                  setMinOne(next === null);
                  if (next) onChange({ ...value, categories: next });
                }}
              >
                <Icon className={styles.icon} aria-hidden="true" />
                {t(label)}
                <span className={styles.tick} aria-hidden="true">
                  <Check />
                </span>
              </button>
            </li>
          ))}
        </ul>
        {minOne ? (
          <p className={formStyles.message} role="status">
            <CircleAlert aria-hidden="true" />
            {t('setup.host.minOne')}
          </p>
        ) : null}
        {allSelected ? null : (
          <button
            type="button"
            className={styles.tagButton}
            onClick={() => {
              setMinOne(false);
              onChange({ ...value, categories: CATEGORIES.map((c) => c.id) });
            }}
          >
            {t('setup.host.selectAll')}
          </button>
        )}
      </section>

      <Segmented
        label={t('setup.host.difficulty')}
        options={DIFFICULTIES.map((d) => ({ value: d, label: t(`difficulty.${d}`) }))}
        value={value.difficulty}
        onChange={(difficulty) => {
          onChange({ ...value, difficulty });
        }}
      />
      <Segmented
        label={t('setup.host.questions')}
        options={options.questionCounts.map((n) => ({ value: n, label: String(n) }))}
        value={value.questionCount}
        onChange={(questionCount) => {
          onChange({ ...value, questionCount });
        }}
      />
      <Segmented
        label={t('setup.host.time')}
        options={options.timeLimitsMs.map((ms) => ({
          value: ms,
          label: t('setup.host.seconds', { n: ms / 1000 }),
        }))}
        value={value.timeLimitMs}
        onChange={(timeLimitMs) => {
          onChange({ ...value, timeLimitMs });
        }}
      />
      <Segmented
        label={t('setup.host.pace')}
        options={PACES.map((pace) => ({ value: pace, label: t(`setup.host.pace.${pace}`) }))}
        value={value.pace ?? 'quick'}
        onChange={(pace) => {
          onChange({ ...value, pace });
        }}
      />
      {options.scenes.length > 0 ? (
        <Segmented
          label={t('setup.host.scene')}
          options={options.scenes.map((scene) => ({
            value: scene,
            label: t(`scene.${scene}.name`),
          }))}
          value={sceneOf(value)}
          onChange={(scene) => {
            onChange({ ...value, scene });
          }}
        />
      ) : null}
      <SwitchRow
        label={t('setup.familyFriendly.label')}
        detail={value.familyFriendly ? t('setup.familyFriendly.on') : t('setup.familyFriendly.off')}
        checked={value.familyFriendly}
        onChange={(familyFriendly) => {
          onChange({ ...value, familyFriendly });
        }}
      />

      <div className="sticky bottom-0 mt-auto grid gap-3 bg-bg-base/90 pt-3 pb-1 backdrop-blur-sm">
        {error ? (
          <p className={cn(formStyles.message, formStyles.error)} role="alert">
            <CircleAlert aria-hidden="true" />
            {error}
          </p>
        ) : null}
        <p
          className="type-caption flex items-center justify-center gap-1.5 text-text-muted"
          aria-live="polite"
        >
          <Clock className="size-3.5" aria-hidden="true" />
          {t('setup.host.estimate', {
            min: estimateMinutes(options.paces[value.pace ?? 'quick'], value),
            n: value.questionCount,
          })}
        </p>
        <Button type="submit" size="lg" block disabled={busy} aria-busy={busy}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
