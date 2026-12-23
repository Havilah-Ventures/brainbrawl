'use client';

import type { CommandError, GameSettings } from '@quizcrown/contracts';
import { House, LoaderCircle, RefreshCw, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { StateScreen } from '@/components/ui/state-screen';
import { t } from '@/copy';
import { errorText } from '@/features/entry/error-text';
import { saveLastRoom } from '@/features/entry/last-room';
import { pickAvatar } from '@/features/entry/pick-avatar';
import { loadProfile } from '@/features/entry/profile';
import gameStyles from '@/features/game/game.module.css';
import { HostSetup } from '@/features/host/host-setup';
import { startSoloAction } from '@/features/lobby/actions';
import { useMounted } from '@/lib/use-mounted';
import type { SettingsOptions } from '@/server/ruleset';
import { loadSoloSettings, saveSoloSettings, soloSettings } from './storage';

/** S1 → S2: Quick game starts at once; `?choose=1` shows Choose first (design guide §17). */
export function SoloFlow({ options }: { options: SettingsOptions }) {
  // The settings and the profile live in this phone's storage.
  return useMounted() ? (
    <Suspense fallback={null}>
      <SoloSteps options={options} />
    </Suspense>
  ) : null;
}

type Step = { at: 'starting' } | { at: 'choosing' } | { at: 'failed'; error: CommandError | null };

function SoloSteps({ options }: { options: SettingsOptions }) {
  const router = useRouter();
  // From the address Next is rendering, which a link updates before the browser's address bar.
  const choosing = useSearchParams().has('choose');
  const [step, setStep] = useState<Step>({ at: choosing ? 'choosing' : 'starting' });
  const [settings, setSettings] = useState<GameSettings>(
    () => loadSoloSettings() ?? soloSettings(),
  );
  const [chooseError, setChooseError] = useState<string | null>(null);
  const startedRef = useRef(false);

  async function start(chosen: GameSettings) {
    setStep({ at: 'starting' });
    try {
      // Supabase loads on the way in, not with the page (bundle budget).
      const { ensureSignedIn } = await import('@/lib/supabase-browser');
      await ensureSignedIn();
      // The remembered name and avatar, or "You" and a free one: nobody else sees them.
      const profile = loadProfile();
      const avatar = profile?.avatar ?? pickAvatar([], null) ?? 'spark';
      const attempt = (nickname: string) =>
        startSoloAction({
          settings: chosen,
          nickname,
          avatar: { kind: 'preset', presetId: avatar },
        });
      let result = await attempt(profile?.nickname.trim() ? profile.nickname : t('solo.you'));
      if (!result.ok && result.error === 'join.nickname.rejected')
        result = await attempt(t('solo.you'));
      if (!result.ok) {
        if (choosing) {
          setChooseError(errorText(result.error));
          setStep({ at: 'choosing' });
        } else {
          setStep({ at: 'failed', error: result.error });
        }
        return;
      }
      saveLastRoom(result.value.code);
      router.replace(`/r/${result.value.code}`);
    } catch {
      setStep({ at: 'failed', error: null });
    }
  }

  // Quick game: one tap on Home is the whole start, once, on arrival.
  const startQuick = useEffectEvent(() => {
    void start(soloSettings());
  });
  useEffect(() => {
    if (choosing || startedRef.current) return;
    startedRef.current = true;
    startQuick();
  }, [choosing]);

  if (step.at === 'choosing') {
    return (
      <HostSetup
        options={options}
        value={settings}
        onChange={setSettings}
        busy={false}
        error={chooseError}
        title={t('solo.setup.title')}
        submitLabel={t('solo.setup.start')}
        submitVariant="secondary"
        onBack={() => {
          router.push('/');
        }}
        onSubmit={() => {
          setChooseError(null);
          saveSoloSettings(settings);
          void start(settings);
        }}
      />
    );
  }

  if (step.at === 'failed') {
    return (
      <StateScreen
        icon={TriangleAlert}
        tone="bad"
        title={step.error ? errorText(step.error) : t('state.error.title')}
        body={t('state.error.body')}
      >
        <Button
          type="button"
          size="lg"
          block
          onClick={() => {
            void start(choosing ? settings : soloSettings());
          }}
        >
          <RefreshCw aria-hidden="true" />
          {t('common.tryAgain')}
        </Button>
        <Button asChild variant="ghost" size="lg" block>
          <Link href="/">
            <House aria-hidden="true" />
            {t('state.home')}
          </Link>
        </Button>
      </StateScreen>
    );
  }

  return (
    <div className={gameStyles.screen}>
      <div className={gameStyles.intro} role="status">
        <p className={gameStyles.kicker}>{t('solo.starting')}</p>
        <LoaderCircle
          className="mx-auto size-10 animate-spin text-accent-electric motion-reduce:animate-none"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
