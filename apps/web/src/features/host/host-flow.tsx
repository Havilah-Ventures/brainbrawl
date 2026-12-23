'use client';

import type { CommandError, GameSettings } from '@quizcrown/contracts';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { t } from '@/copy';
import { createRoomAction } from '@/features/entry/actions';
import { errorText } from '@/features/entry/error-text';
import { pickAvatar } from '@/features/entry/pick-avatar';
import { PlayerSetup, type PlayerChoice } from '@/features/entry/player-setup';
import { saveLastRoom } from '@/features/entry/last-room';
import { loadProfile, saveProfile } from '@/features/entry/profile';
import { soloSettings } from '@/features/solo/storage';
import { referralFrom } from '@/lib/invite';
import { preloadWhenIdle } from '@/lib/preload';
import { useMounted } from '@/lib/use-mounted';
import type { SettingsOptions } from '@/server/ruleset';
import { Segmented } from '@/components/ui/segmented';
import { HostSetup } from './host-setup';

/** Create: Player setup ("You're hosting"), then Host setup, then the lobby (design guide §13 flow). */
export function HostFlow({ options }: { options: SettingsOptions }) {
  // The remembered profile and the random avatar exist only in the browser.
  return useMounted() ? (
    <Suspense fallback={null}>
      <HostSteps options={options} />
    </Suspense>
  ) : null;
}

function HostSteps({ options }: { options: SettingsOptions }) {
  const router = useRouter();
  const [profile] = useState(loadProfile);
  const [suggested] = useState(() => pickAvatar([], profile?.avatar ?? null));
  const [player, setPlayer] = useState<PlayerChoice | null>(null);
  const [editingPlayer, setEditingPlayer] = useState(true);
  // From solo's "Play with friends" (/host?from=solo): the settings just played (design guide §17).
  const search = useSearchParams();
  const fromSolo = search.get('from') === 'solo';
  // From a crew's "Play for the crown" (/c/[id] → /host?crew=…&name=…): the crew to play for
  // (design guide §20, C7). The server checks membership and the crew's crown again.
  const crew = crewFrom(search.get('crew'), search.get('name'));
  const [forCrown, setForCrown] = useState(crew !== null);
  const [settings, setSettings] = useState<GameSettings>(() =>
    fromSolo ? soloSettings() : options.defaults,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);
  // Fetch Supabase once the page is idle, so the first tap doesn't wait for it.
  useEffect(() => preloadWhenIdle(() => import('@/lib/supabase-browser')), []);

  async function open() {
    if (!player) return;
    setBusy(true);
    setError(null);
    try {
      // Supabase loads here, on the first tap, not with the page (bundle budget).
      const { ensureSignedIn } = await import('@/lib/supabase-browser');
      await ensureSignedIn();
      // A guest arriving from a game's end screen (/host?via=room), read here so the page stays static.
      const via = referralFrom(window.location.search);
      const created = await createRoomAction({
        settings,
        nickname: player.nickname,
        avatar: { kind: 'preset', presetId: player.avatar },
        ...(via ? { via } : {}),
        ...(crew && forCrown ? { crewId: crew.id } : {}),
      });
      if (!created.ok) {
        setError(created.error);
        if (created.error === 'join.nickname.rejected') setEditingPlayer(true);
        return;
      }
      saveProfile(player);
      saveLastRoom(created.value.code);
      router.push(`/r/${created.value.code}`);
    } catch {
      setError('state.error.title');
    } finally {
      setBusy(false);
    }
  }

  if (editingPlayer) {
    return (
      <PlayerSetup
        title={t('setup.player.hostTitle')}
        submitLabel={t('setup.player.hostSubmit')}
        initial={{
          nickname: player?.nickname ?? profile?.nickname ?? '',
          avatar: player?.avatar ?? suggested,
        }}
        taken={[]}
        busy={false}
        error={
          error === 'join.nickname.rejected' ? { about: 'name', text: errorText(error) } : null
        }
        onBack="/"
        onSubmit={(choice) => {
          setPlayer(choice);
          setError(null);
          setEditingPlayer(false);
        }}
      />
    );
  }

  return (
    <HostSetup
      options={options}
      value={settings}
      onChange={setSettings}
      busy={busy}
      error={error ? errorText(error) : null}
      onBack={() => {
        setEditingPlayer(true);
      }}
      onSubmit={() => void open()}
      top={
        crew ? (
          <Segmented
            label={t('setup.kind.label', { crew: crew.name })}
            options={[
              { value: 'quick', label: t('setup.kind.quick') },
              { value: 'crown', label: t('setup.kind.crown') },
            ]}
            value={forCrown ? 'crown' : 'quick'}
            onChange={(kind) => {
              setForCrown(kind === 'crown');
              setError(null);
            }}
          />
        ) : null
      }
    />
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The crew from the address, when it looks like one; the name is only shown, never trusted. */
function crewFrom(id: string | null, name: string | null): { id: string; name: string } | null {
  if (!id || !UUID.test(id)) return null;
  return { id, name: (name ?? '').slice(0, 24) };
}
