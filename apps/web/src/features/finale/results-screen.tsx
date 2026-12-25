import dynamic from 'next/dynamic';
import type { CommandResult, GameSettings, RoomSnapshot } from '@quizcrown/contracts';
import { ChevronRight, LogOut, Share2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Jewel } from '@/components/room/jewel';
import play from '@/components/room/play.module.css';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { t } from '@/copy';
import { tr } from '@/copy/room';
import { errorText } from '@/features/entry/error-text';
import wide from '@/room/wide.module.css';
import board from '@/features/game/board.module.css';
import { playerMap } from '@/features/game/parts';
import { HostSetup } from '@/features/host/host-setup';
import {
  leaveRoomAction,
  startGameAction,
  updateSettingsAction,
  voteRematchAction,
} from '@/features/lobby/actions';
import { cn } from '@/lib/cn';
import { formatPlace, formatPoints } from '@/lib/format';
import { RESULTS_TOP, reactionFor } from '@/room/finale-view';
import { type ShareCardContent, shareCardContent } from '@/room/share-card';
import type { SettingsOptions } from '@/server/ruleset';
import { useCrownMoment } from '@/features/crown/use-crown-moment';
import { FeedbackCard } from './feedback-card';
import styles from './results.module.css';
import { drawShareCard, shareCard } from './share-card-canvas';

// Only crew members' and crown matches' results load it.
const ResultsCrew = dynamic(() =>
  import('@/features/crown/results-crew').then((m) => m.ResultsCrew),
);

interface ResultsScreenProps {
  snapshot: RoomSnapshot;
  options: SettingsOptions;
  /** The Daily is on: a guest's next step after their own room (design guide §16). */
  daily: boolean;
  /** Crews are on (ADR-0033): a quick game offers to keep the group (design guide §20, C3). */
  crews?: boolean;
  showToast: (text: string, tone?: 'info' | 'error') => void;
  onLeft: () => void;
}

/**
 * Screen 13 in the crown room (ADR-0043): your place, the rematch vote (the Phase 1 metric), and
 * the final standings as hairline rows, the leader with a small jewel. Names only.
 */
export function ResultsScreen({
  snapshot,
  options,
  daily,
  crews = false,
  showToast,
  onLeft,
}: ResultsScreenProps) {
  const [busy, setBusy] = useState(false);
  const [voted, setVoted] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [editing, setEditing] = useState<GameSettings | null>(null);
  const [editError, setEditError] = useState<string | null>(null);

  const roomId = snapshot.room.id;
  const game = snapshot.game;
  const standings = game?.standings ?? [];
  const players = playerMap(snapshot);
  const meId = snapshot.me?.playerId ?? '';
  const isHost = snapshot.me?.isHost ?? false;
  const mine = standings.find((s) => s.playerId === meId);
  const votes = game?.rematchVotes ?? [];
  const inForRematch = voted || votes.includes(meId);
  const host = players.get(snapshot.room.hostPlayerId ?? '');
  const shown = showAll ? standings : standings.slice(0, RESULTS_TOP);
  const card = useMemo(() => shareCardContent(snapshot), [snapshot]);
  // After a steal, the rematch names who lost the crown (design guide §20, C9).
  const moment = useCrownMoment(snapshot.room.crown?.counts && game ? game.id : null);
  const robbed = moment?.kind === 'stolen' ? moment : null;

  // Draw the card ahead of the tap: the share sheet must open soon after it.
  useEffect(() => {
    if (card) void renderCard(card).catch(() => undefined);
  }, [card]);

  async function share(content: ShareCardContent) {
    setSharing(true);
    try {
      await shareCard(await renderCard(content), content, t('share.title'));
    } catch {
      showToast(t('final.shareFailed'), 'error');
    } finally {
      setSharing(false);
    }
  }

  async function run(action: () => Promise<CommandResult<unknown>>): Promise<boolean> {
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

  const rematchLabel = isHost
    ? robbed?.previousIsMe
      ? t('final.rematch.takeBackStart', { n: votes.length })
      : robbed?.previous
        ? t('final.rematch.wantsBackStart', { holder: robbed.previous.nickname, n: votes.length })
        : t('final.rematch.start', { n: votes.length })
    : robbed?.previousIsMe
      ? t('final.rematch.takeBack')
      : robbed?.previous
        ? t('final.rematch.wantsBack', { holder: robbed.previous.nickname })
        : t('final.rematch.vote');

  return (
    <div className={cn(styles.screen, wide.wide)}>
      <div className={wide.main}>
        <header className={styles.head}>
          <p className={play.kicker}>{t('final.title')}</p>
          {mine ? (
            <>
              <h1 className={styles.place}>
                <b>{formatPlace(mine.rank)}</b> {t('final.of', { n: standings.length })}
              </h1>
              <p className={styles.react}>{reactionText(snapshot, meId)}</p>
            </>
          ) : (
            <>
              <h1 className="sr-only">{t('final.title')}</h1>
              <p className={styles.react}>{t('final.sitOut')}</p>
            </>
          )}
        </header>

        {mine ? (
          <dl className={styles.stats}>
            <div>
              <dt>{t('final.stats.points')}</dt>
              <dd>{formatPoints(mine.score)}</dd>
            </div>
            <div>
              <dt>{t('final.stats.correct')}</dt>
              <dd>
                {t('final.stats.correctValue', {
                  n: mine.rightAnswers,
                  total: game?.questionCount ?? 0,
                })}
              </dd>
            </div>
            <div>
              <dt>{t('final.stats.streak')}</dt>
              <dd>{mine.bestStreak}</dd>
            </div>
          </dl>
        ) : null}

        {/* B6 and ADR-0028: Rematch first, above the standings and the rating. */}
        <section className={styles.rematch} aria-label={t('final.rematch.label')}>
          <p className={styles.meter} role="status">
            {votes.length === 0
              ? t('final.rematch.none')
              : votes.length === 1
                ? t('final.rematch.meterOne', { n: 1 })
                : t('final.rematch.meterMany', { n: votes.length })}
          </p>
          {isHost ? (
            <>
              <Button
                type="button"
                size="lg"
                block
                className={styles.balance}
                disabled={busy}
                onClick={() => {
                  void run(() => startGameAction({ roomId }));
                }}
              >
                {rematchLabel}
              </Button>
              <button
                type="button"
                className={styles.textButton}
                disabled={busy}
                onClick={() => {
                  setEditError(null);
                  setEditing(snapshot.room.settings);
                }}
              >
                {t('final.rematch.settings')}
              </button>
            </>
          ) : mine ? (
            inForRematch ? (
              <p className={styles.voted} role="status">
                {t('final.rematch.voted')}
              </p>
            ) : (
              <Button
                type="button"
                size="lg"
                block
                className={styles.balance}
                disabled={busy}
                onClick={() => {
                  setVoted(true);
                  void run(() => voteRematchAction({ roomId })).then((ok) => {
                    if (!ok) setVoted(false);
                  });
                }}
              >
                {rematchLabel}
              </Button>
            )
          ) : null}
          {!isHost && host ? (
            <p className={styles.note}>{t('final.rematch.waiting', { host: host.nickname })}</p>
          ) : null}
        </section>

        {/* The crew's part, after Rematch (ADR-0028's order stays): C3 and C9. */}
        {snapshot.room.crown || (crews && !snapshot.room.solo) ? (
          <ResultsCrew snapshot={snapshot} showToast={showToast} />
        ) : null}

        <nav aria-label={t('final.more')}>
          <ul className={styles.links}>
            {/* Every room recruits (ADR-0028): a guest can host their own game in two taps. */}
            {!isHost ? (
              <li>
                <Link className={styles.link} href="/host?via=room">
                  {t('final.hostOwn')}
                  <ChevronRight aria-hidden="true" />
                </Link>
              </li>
            ) : null}
            {!isHost && daily ? (
              <li>
                <Link className={styles.link} href="/daily">
                  {t('home.daily.play')}
                  <ChevronRight aria-hidden="true" />
                </Link>
              </li>
            ) : null}
            {card ? (
              <li>
                <button
                  type="button"
                  className={styles.link}
                  disabled={sharing}
                  onClick={() => {
                    void share(card);
                  }}
                >
                  {t('final.share')}
                  <Share2 aria-hidden="true" />
                </button>
              </li>
            ) : null}
            <li>
              <button
                type="button"
                className={styles.link}
                onClick={() => {
                  setLeaving(true);
                }}
              >
                {t('final.leave')}
                <LogOut aria-hidden="true" />
              </button>
            </li>
          </ul>
        </nav>
        <Link className={styles.news} href="/news?from=results">
          {t('final.news')}
        </Link>
      </div>
      <div className={wide.side}>
        <section className={styles.side} aria-labelledby="final-standings">
          <h2 className={styles.label} id="final-standings">
            {t('final.standings')}
          </h2>
          <ol className={board.list} aria-labelledby="final-standings">
            {shown.map((s) => {
              const player = players.get(s.playerId);
              if (!player) return null;
              const you = s.playerId === meId;
              return (
                <li key={s.playerId} className={cn(board.row, styles.row, you && board.isYou)}>
                  <span className={board.rank}>{s.rank}</span>
                  <span className={board.name}>
                    <span className={board.nameLine}>
                      {s.rank === 1 ? (
                        <span className={board.leader} role="img" aria-label={tr('board.leader')}>
                          <Jewel state="right" />
                        </span>
                      ) : null}
                      <span className={board.nameText}>{player.nickname}</span>
                      {you ? <span className={board.you}>{tr('board.youMark')}</span> : null}
                    </span>
                  </span>
                  <span className={board.score}>{formatPoints(s.score)}</span>
                </li>
              );
            })}
          </ol>
          {standings.length > RESULTS_TOP ? (
            <button
              type="button"
              className={styles.more}
              aria-expanded={showAll}
              onClick={() => {
                setShowAll(!showAll);
              }}
            >
              {showAll
                ? t('final.showTop', { n: RESULTS_TOP })
                : t('final.seeAll', { n: standings.length })}
            </button>
          ) : null}
        </section>

        {mine && game ? (
          <FeedbackCard
            key={game.id}
            gameId={game.id}
            questions={(game.final?.questions ?? []).map((q) => ({
              no: q.no,
              text: q.text,
              target: { kind: 'round', roundId: q.roundId },
            }))}
            showToast={showToast}
          />
        ) : null}
      </div>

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

/** One drawing per card: the tap reuses the one made when the screen opened. */
let drawn: { key: string; png: Promise<Blob> } | null = null;

function renderCard(card: ShareCardContent): Promise<Blob> {
  const key = JSON.stringify(card);
  if (drawn?.key !== key) {
    const png = drawShareCard(card);
    drawn = { key, png };
    png.catch(() => {
      if (drawn?.png === png) drawn = null; // a failed drawing is tried again on the tap
    });
  }
  return drawn.png;
}

function reactionText(snapshot: RoomSnapshot, meId: string): string {
  const reaction = reactionFor(snapshot.game?.standings ?? [], meId);
  if (reaction.kind === 'win') return t('final.react.win');
  if (reaction.kind === 'close') {
    const name = snapshot.players.find((p) => p.id === reaction.leaderId)?.nickname ?? '';
    return t('final.react.close', { gap: formatPoints(reaction.gap), name });
  }
  return t('final.react.other');
}
