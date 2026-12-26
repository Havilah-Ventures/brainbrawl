'use client';

import type { CommandResult, GameSettings, RoomSnapshot } from '@quizcrown/contracts';
import { DoorClosed, House, LogOut, RefreshCw, TriangleAlert, WifiOff } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AvatarPortrait } from '@/components/brand/avatar-portrait';
import { SceneBackdrop } from '@/components/room/scene-backdrop';
import { MusicToggle } from '@/components/ui/music-toggle';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import formStyles from '@/components/ui/form.module.css';
import overlayStyles from '@/components/ui/overlay.module.css';
import { ScreenHeader } from '@/components/ui/screen-header';
import { SoundStylePicker } from '@/components/ui/sound-style-picker';
import { SoundToggle } from '@/components/ui/sound-toggle';
import { StateScreen } from '@/components/ui/state-screen';
import { Toaster, useToasts } from '@/components/ui/toaster';
import { t } from '@/copy';
import { errorText } from '@/features/entry/error-text';
import { MAX_PLAYERS, MIN_PLAYERS } from '@/features/entry/limits';
import { forgetLastRoom } from '@/features/entry/last-room';
import { GameScreen } from '@/features/game/game-screen';
import { HostSetup } from '@/features/host/host-setup';
import { cn } from '@/lib/cn';
import { showsScene } from '@/lib/scenes';
import { endQuiet, installSoundUnlock, quietForScreen } from '@/lib/sound';
import { useWakeLock } from '@/lib/wake-lock';
import { RELOAD_AFTER_MS, onlineIds, type Notice, type PresenceView } from '@/room/decide';
import { useGame } from '@/room/use-game';
import { useRoomMusic } from '@/room/use-music';
import { useRoom, type Connection } from '@/room/use-room';
import type { SettingsOptions } from '@/server/ruleset';
import {
  leaveRoomAction,
  musicToggledAction,
  removePlayerAction,
  startGameAction,
  updateSettingsAction,
} from './actions';
import { CodeCard } from './code-card';
import wide from '@/room/wide.module.css';
import styles from './lobby.module.css';
import { PlayerGrid } from './player-grid';
import { SettingsSummary } from './settings-summary';

type Player = RoomSnapshot['players'][number];

// TV mode (ADR-0035): the host's Show on a big screen, loaded only where it's on.
const ScreenControl = dynamic(() =>
  import('@/features/tv/screen-control').then((m) => m.ScreenControl),
);

/** The room: the lobby, then the game, on one route (docs/tech/01#why-one-room-route). */
export function RoomScreen({
  code,
  options,
  daily = false,
  crews = false,
  tv = false,
  scannedScreen,
}: {
  code: string;
  options: SettingsOptions;
  /** The Daily is on: guests see it at the end (ADR-0028). */
  daily?: boolean;
  crews?: boolean;
  /** TV mode is on (ADR-0035): the host can pair a big screen. */
  tv?: boolean;
  /** A screen's code the host's phone scanned off the TV. */
  scannedScreen?: string | undefined;
}) {
  const router = useRouter();
  const { toasts, show, dismiss } = useToasts();
  const onNotice = useCallback(
    (notice: Notice) => {
      show(t(notice.key, notice.params));
    },
    [show],
  );
  const { view, presence, connection, refresh, clock, answered } = useRoom(code, onNotice);
  // A big screen plays the room's sound (design guide §21): phones go quiet while one is paired.
  const quietRoom = view.at === 'room' && view.snapshot.room.screen ? view.snapshot.room.id : null;
  useEffect(() => {
    if (quietRoom) quietForScreen(quietRoom);
    else endQuiet();
  }, [quietRoom]);
  useEffect(() => endQuiet, []);
  const onSendFailed = useCallback(() => {
    show(t('question.sendFailed'), 'error');
  }, [show]);
  const game = useGame(
    view.at === 'room' ? view.snapshot : null,
    clock,
    refresh,
    answered,
    onSendFailed,
  );
  const leftRef = useRef(false);

  useWakeLock(view.at === 'room');
  // Browsers allow sound only after a tap; every tap in the room counts.
  useEffect(() => installSoundUnlock(), []);

  useEffect(() => {
    if (view.at === 'notMember' && !leftRef.current) router.replace(`/join/${code}`);
    if (view.at === 'removed' || view.at === 'closed') forgetLastRoom();
  }, [view.at, code, router]);

  const leave = useCallback(() => {
    leftRef.current = true;
    forgetLastRoom();
    router.replace('/');
  }, [router]);

  let content;
  if (view.at === 'room' && game.stage && game.stage.kind !== 'lobby') {
    content = (
      <div className="flex flex-1 flex-col gap-4">
        <ReconnectingBanner connection={connection} />
        <div
          className={cn(
            'flex flex-1 flex-col',
            connection === 'reconnecting' && overlayStyles.frozen,
          )}
        >
          <GameScreen
            snapshot={view.snapshot}
            game={game}
            showToast={show}
            options={options}
            daily={daily}
            crews={crews}
            onLeft={leave}
          />
        </div>
      </div>
    );
  } else if (view.at === 'room') {
    content = (
      <Lobby
        snapshot={view.snapshot}
        presence={presence}
        connection={connection}
        options={options}
        showToast={show}
        onLeft={leave}
        tv={tv}
        scannedScreen={scannedScreen}
      />
    );
  } else if (view.at === 'removed' || view.at === 'closed') {
    const removed = view.at === 'removed';
    content = (
      <StateScreen
        icon={removed ? LogOut : DoorClosed}
        tone="warn"
        title={t(removed ? 'state.removed.title' : 'state.closed.title')}
        body={t(removed ? 'state.removed.body' : 'state.closed.body')}
      >
        <Button asChild size="lg" block>
          <Link href="/host">{t('home.create')}</Link>
        </Button>
        <Button asChild variant="ghost" size="lg" block>
          <Link href="/">
            <House aria-hidden="true" />
            {t('state.home')}
          </Link>
        </Button>
      </StateScreen>
    );
  } else if (view.at === 'offline') {
    content = (
      <StateScreen icon={WifiOff} title={t('state.offline.title')} body={t('state.offline.body')}>
        <Button
          type="button"
          size="lg"
          block
          onClick={() => {
            void refresh();
          }}
        >
          <RefreshCw aria-hidden="true" />
          {t('common.tryAgain')}
        </Button>
      </StateScreen>
    );
  } else if (view.at === 'error') {
    content = (
      <StateScreen
        icon={TriangleAlert}
        tone="bad"
        title={t('state.error.title')}
        body={t('state.error.body')}
      >
        <Button
          type="button"
          size="lg"
          block
          onClick={() => {
            window.location.reload();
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
  } else {
    content = (
      <p className="m-auto text-text-secondary" role="status">
        {t('common.loading')}
      </p>
    );
  }

  // The host's scene (ADR-0044), behind the lobby, the round intro and the podium. A room keeps a
  // scene only while the SCENES switch was on; without one, the page stays plain.
  const scene = view.at === 'room' ? view.snapshot.room.settings.scene : undefined;
  // Its music (ADR-0044): on the host's phone by default, off on players' phones.
  useRoomMusic({
    roomId: view.at === 'room' ? view.snapshot.room.id : '',
    role: view.at === 'room' && view.snapshot.me?.isHost ? 'host' : 'player',
    screenPaired: view.at === 'room' && Boolean(view.snapshot.room.screen),
    scene,
    moment: view.at === 'room' ? (game.stage ?? null) : null,
  });

  return (
    <>
      {scene && showsScene(game.stage ?? null) ? <SceneBackdrop scene={scene} /> : null}
      {content}
      <Toaster toasts={toasts} onDismiss={dismiss} />
    </>
  );
}

interface LobbyProps {
  snapshot: RoomSnapshot;
  presence: PresenceView | null;
  connection: Connection;
  options: SettingsOptions;
  showToast: (text: string, tone?: 'info' | 'error') => void;
  onLeft: () => void;
  tv: boolean;
  scannedScreen: string | undefined;
}

function Lobby({
  snapshot,
  presence,
  connection,
  options,
  showToast,
  onLeft,
  tv,
  scannedScreen,
}: LobbyProps) {
  const [editing, setEditing] = useState<GameSettings | null>(null);
  const [removing, setRemoving] = useState<Player | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const roomId = snapshot.room.id;
  const meId = snapshot.me?.playerId ?? '';
  const isHost = snapshot.me?.isHost ?? false;
  const crown = snapshot.room.crown;
  const players = snapshot.players.filter((p) => p.status === 'active');
  const me = players.find((p) => p.id === meId);
  const host = players.find((p) => p.id === snapshot.room.hostPlayerId);
  const online = onlineIds(snapshot, presence);
  const enough = online.size >= MIN_PLAYERS;

  async function run(action: () => Promise<CommandResult<unknown>>) {
    setBusy(true);
    try {
      const result = await action();
      if (!result.ok) showToast(errorText(result.error), 'error');
      return result.ok;
    } catch {
      showToast(t('state.error.title'), 'error');
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (editing) {
    return (
      <HostSetup
        options={options}
        value={editing}
        onChange={setEditing}
        busy={busy}
        error={editError}
        submitLabel={t('setup.host.save')}
        onBack={() => {
          setEditing(null);
        }}
        onSubmit={() => {
          setEditError(null);
          setBusy(true);
          updateSettingsAction({ roomId, settings: editing })
            .then((result) => {
              if (result.ok) setEditing(null);
              else setEditError(errorText(result.error));
            })
            .catch(() => {
              setEditError(t('state.error.title'));
            })
            .finally(() => {
              setBusy(false);
            });
        }}
      />
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <ReconnectingBanner connection={connection} />
      <div
        className={cn(
          'flex flex-1 flex-col gap-5',
          wide.wide,
          connection === 'reconnecting' && overlayStyles.frozen,
        )}
      >
        <div className={wide.full}>
          <ScreenHeader
            title={
              me
                ? t(isHost ? 'lobby.title.host' : 'lobby.title.player', { name: me.nickname })
                : t('setup.player.title', { code: snapshot.room.code })
            }
            back={() => {
              setLeaving(true);
            }}
            backText={t('lobby.leave.confirm')}
            backLabel={t('lobby.leave.label')}
            action={
              snapshot.room.settings.scene ? (
                <div className="flex gap-2">
                  <MusicToggle
                    where={{
                      roomId: snapshot.room.id,
                      role: isHost ? 'host' : 'player',
                      screenPaired: Boolean(snapshot.room.screen),
                    }}
                    onToggled={(on) => {
                      void musicToggledAction({ roomId: snapshot.room.id, on }).catch(
                        () => undefined,
                      );
                    }}
                  />
                  <SoundToggle />
                </div>
              ) : (
                <SoundToggle />
              )
            }
          />
        </div>
        <div className={wide.main}>
          {isHost ? (
            <CodeCard code={snapshot.room.code} onNotice={showToast} />
          ) : me ? (
            <div className={styles.me}>
              <AvatarPortrait id={me.avatar.presetId} size={48} decorative />
              <div>
                {host ? (
                  <p className={styles.waiting} role="status">
                    {t('lobby.waitingFor', { host: host.nickname })}
                  </p>
                ) : null}
                <p className={styles.room}>
                  {t('setup.player.title', { code: snapshot.room.code })}
                </p>
              </div>
            </div>
          ) : null}
          {isHost && tv && !snapshot.room.solo ? (
            <ScreenControl snapshot={snapshot} showToast={showToast} scannedCode={scannedScreen} />
          ) : null}

          {crown ? <CrownStrip crown={crown} me={meId} /> : null}

          <SettingsSummary
            settings={snapshot.room.settings}
            onEdit={
              isHost
                ? () => {
                    setEditError(null);
                    setEditing(snapshot.room.settings);
                  }
                : undefined
            }
          />

          <SoundStylePicker />
        </div>

        <div className={wide.side}>
          <section className="grid gap-3" aria-labelledby="players-label">
            <h2 id="players-label" className={formStyles.sectionLabel}>
              {t('lobby.players', { n: players.length, max: MAX_PLAYERS })}
            </h2>
            <PlayerGrid
              players={players}
              meId={meId}
              hostId={snapshot.room.hostPlayerId}
              online={online}
              onRemove={isHost ? setRemoving : undefined}
              crown={crown}
            />
          </section>

          {isHost ? (
            <div className="sticky bottom-0 mt-auto bg-bg-base/90 pt-3 pb-1 backdrop-blur-sm">
              <Button
                type="button"
                size="lg"
                block
                aria-disabled={!enough}
                disabled={busy}
                onClick={() => {
                  if (!enough) {
                    showToast(t('lobby.needPlayers', { n: MIN_PLAYERS }));
                    return;
                  }
                  void run(() => startGameAction({ roomId }));
                }}
              >
                {enough ? t('lobby.start') : t('lobby.needPlayers', { n: MIN_PLAYERS })}
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={removing !== null}
        title={t('host.remove.title', { name: removing?.nickname ?? '' })}
        body={t('host.remove.body')}
        cancelLabel={t('host.remove.cancel')}
        confirmLabel={t('host.remove.confirm')}
        busy={busy}
        onCancel={() => {
          setRemoving(null);
        }}
        onConfirm={() => {
          if (!removing) return;
          const playerId = removing.id;
          void run(() => removePlayerAction({ roomId, playerId })).then(() => {
            setRemoving(null);
          });
        }}
      />
      <ConfirmDialog
        open={leaving}
        title={t('lobby.leave.title')}
        body={t('lobby.leave.body')}
        cancelLabel={t('lobby.leave.cancel')}
        confirmLabel={t('lobby.leave.confirm')}
        busy={busy}
        onCancel={() => {
          setLeaving(false);
        }}
        onConfirm={() => {
          void run(() => leaveRoomAction({ roomId })).then((ok) => {
            setLeaving(false);
            if (ok) onLeft();
          });
        }}
      />
    </div>
  );
}

/** "Reconnecting…" over a dimmed, frozen screen; Reload after 20 s (design guide §13 states). */
function ReconnectingBanner({ connection }: { connection: Connection }) {
  const [stuck, setStuck] = useState(false);
  useEffect(() => {
    if (connection !== 'reconnecting') return;
    const timer = window.setTimeout(() => {
      setStuck(true);
    }, RELOAD_AFTER_MS);
    return () => {
      window.clearTimeout(timer);
      setStuck(false);
    };
  }, [connection]);

  if (connection !== 'reconnecting') return null;
  return (
    <div className={overlayStyles.banner} role="status">
      <WifiOff aria-hidden="true" />
      <div>
        {t('state.reconnecting.title')}
        <small>{t('state.reconnecting.body')}</small>
      </div>
      {stuck ? (
        <Button
          type="button"
          variant="ghost"
          onClick={() => {
            window.location.reload();
          }}
        >
          {t('state.reconnecting.reload')}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * A crown match (design guide §20, C8): the strip under the code, and who can take the crown.
 * The crown and "Guest" always come with words.
 */
function CrownStrip({
  crown,
  me,
}: {
  crown: NonNullable<RoomSnapshot['room']['crown']>;
  me: string;
}) {
  const guest = !crown.members.includes(me);
  return (
    <div className="grid gap-2">
      <p className={styles.crownStrip}>{t('lobby.crown.strip', { crew: crown.crewName })}</p>
      <p className={styles.crownNote}>
        {!crown.counts
          ? t('lobby.crown.notCounting')
          : guest
            ? t('lobby.crown.youGuest')
            : t('lobby.crown.guests')}
      </p>
    </div>
  );
}
