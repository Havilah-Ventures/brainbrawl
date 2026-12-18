'use client';

import type { RoomSnapshot } from '@brainbrawl/contracts';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BrawlerAvatar } from '@/components/brand/brawler-avatar';
import { Button } from '@/components/ui/button';
import formStyles from '@/components/ui/form.module.css';
import { t } from '@/copy';
import { loadSnapshot } from './load-snapshot';

type View = { at: 'loading' } | { at: 'error' } | { at: 'room'; snapshot: RoomSnapshot };

/**
 * The room, rendered from its snapshot. For now a simple lobby: milestone 1.3c adds the live
 * lobby (Realtime, Presence, heartbeat, host controls).
 */
export function RoomScreen({ code }: { code: string }) {
  const router = useRouter();
  const [view, setView] = useState<View>({ at: 'loading' });

  useEffect(() => {
    let current = true;
    void loadSnapshot(code).then((result) => {
      if (!current) return;
      if (result.kind === 'notMember') router.replace(`/join/${code}`);
      else
        setView(result.kind === 'ok' ? { at: 'room', snapshot: result.snapshot } : { at: 'error' });
    });
    return () => {
      current = false;
    };
  }, [code, router]);

  if (view.at === 'loading') {
    return (
      <p className="m-auto text-text-secondary" role="status">
        {t('common.loading')}
      </p>
    );
  }
  if (view.at === 'error') {
    return (
      <div className="m-auto grid justify-items-center gap-4 text-center" role="alert">
        <h1 className="type-display-s">{t('state.error.title')}</h1>
        <p className="text-text-secondary">{t('state.error.body')}</p>
        <Button
          type="button"
          onClick={() => {
            window.location.reload();
          }}
        >
          {t('common.tryAgain')}
        </Button>
      </div>
    );
  }

  const { snapshot } = view;
  const me = snapshot.players.find((p) => p.id === snapshot.me?.playerId);
  const active = snapshot.players.filter((p) => p.status === 'active');
  return (
    <div className="flex flex-1 flex-col gap-5">
      <header className="grid justify-items-center gap-1 pt-4 text-center">
        <span className={formStyles.sectionLabel}>{t('lobby.code.label')}</span>
        <p
          className="type-display-l tracking-[0.12em]"
          aria-label={snapshot.room.code.replace(/(.)(?=.)/g, '$1 ')}
        >
          {snapshot.room.code}
        </p>
      </header>
      {me ? (
        <div className="grid justify-items-center gap-2.5">
          <BrawlerAvatar id={me.avatar.presetId} size={96} you />
          <h1 className="type-display-m text-center">
            {snapshot.me?.isHost
              ? t('lobby.title.host', { name: me.nickname })
              : t('lobby.title.player', { name: me.nickname })}
          </h1>
        </div>
      ) : null}
      <section className="grid gap-3" aria-labelledby="players-label">
        <h2 id="players-label" className={formStyles.sectionLabel}>
          {t('lobby.players', { n: active.length })}
        </h2>
        <ul className="grid grid-cols-3 gap-3">
          {active.map((player) => (
            <li key={player.id} className="grid justify-items-center gap-1 text-center">
              <BrawlerAvatar
                id={player.avatar.presetId}
                size={56}
                decorative
                you={player.id === me?.id}
              />
              <span className="type-label w-full truncate">{player.nickname}</span>
              {player.id === snapshot.room.hostPlayerId ? (
                <span className="type-caption text-accent-highlight">{t('lobby.host')}</span>
              ) : player.id === me?.id ? (
                <span className="type-caption text-accent-electric">{t('lobby.you')}</span>
              ) : null}
            </li>
          ))}
        </ul>
      </section>
      <p className="type-caption mt-auto text-center text-text-muted">{t('lobby.soon')}</p>
    </div>
  );
}
