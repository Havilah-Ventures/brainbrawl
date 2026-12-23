'use client';

import type { RoomSnapshot } from '@quizcrown/contracts';
import { Share2 } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { tc } from '@/copy/crew';
import { joinFromRoomAction } from '@/features/crew/actions';
import { rememberCrews } from '@/features/crew/crew-flag';
import { CrownIcon } from '@/features/crew/parts';
import { errorText } from '@/features/entry/error-text';
import { crownMomentAction, shareStealAction } from '@/features/lobby/actions';
import styles from './results-crew.module.css';

interface ResultsCrewProps {
  snapshot: RoomSnapshot;
  showToast: (text: string, tone?: 'info' | 'error') => void;
}

/**
 * The crew's part of the results (design guide §20), after Rematch (ADR-0028's order stays):
 * a crown match offers to share the steal (C9); a quick game offers its host to keep the group
 * (C3), then each player to join the crew, on their own phone.
 */
export function ResultsCrew({ snapshot, showToast }: ResultsCrewProps) {
  if (snapshot.room.crown?.counts && snapshot.game) {
    return <ShareSteal gameId={snapshot.game.id} showToast={showToast} />;
  }
  if (snapshot.room.crown) return null;
  const isHost = snapshot.me?.isHost ?? false;
  const offer = snapshot.room.crew;
  if (!offer) {
    return isHost ? <KeepGroup roomId={snapshot.room.id} code={snapshot.room.code} /> : null;
  }
  // The host started the crew: they're in it.
  if (isHost || offer.joined) return null;
  const me = snapshot.players.find((p) => p.id === snapshot.me?.playerId);
  return me ? (
    <JoinOffer
      roomId={snapshot.room.id}
      crewName={offer.crewName}
      ownerName={offer.ownerName}
      nickname={me.nickname}
      avatar={me.avatar.presetId}
    />
  ) : null;
}

/** C3, for the host: a gold card, after Rematch. */
function KeepGroup({ roomId, code }: { roomId: string; code: string }) {
  return (
    <section className={styles.card} aria-labelledby="keep-title">
      <CrownIcon className={styles.crown} />
      <h2 id="keep-title">{tc('crew.keep.title')}</h2>
      <p>{tc('crew.keep.body')}</p>
      <Button asChild block>
        <Link href={`/c/new?${new URLSearchParams({ room: roomId, code }).toString()}`}>
          {tc('crew.keep.go')}
        </Link>
      </Button>
    </section>
  );
}

/** C3, for each player once the crew exists: nobody is added without tapping here. */
function JoinOffer(props: {
  roomId: string;
  crewName: string;
  ownerName: string | null;
  nickname: string;
  avatar: RoomSnapshot['players'][number]['avatar']['presetId'];
}) {
  const [state, setState] = useState<'offer' | 'busy' | 'later' | { crewId: string }>('offer');
  const [error, setError] = useState<string | null>(null);
  if (state === 'later') return null;
  if (typeof state === 'object') {
    return (
      <section className={styles.card} role="status">
        <p className={styles.done}>{tc('crew.offer.done', { crew: props.crewName })}</p>
        <Button asChild variant="secondary" block>
          <Link href={`/c/${state.crewId}`}>{tc('crew.offer.open')}</Link>
        </Button>
      </section>
    );
  }
  return (
    <section className={styles.card} aria-labelledby="offer-title">
      <CrownIcon className={styles.crown} />
      <h2 id="offer-title">
        {props.ownerName
          ? tc('crew.offer.title', { owner: props.ownerName, crew: props.crewName })
          : tc('crew.offer.titlePlain', { crew: props.crewName })}
      </h2>
      <p>{tc('crew.offer.body', { name: props.nickname })}</p>
      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}
      <div className={styles.pair}>
        <Button
          type="button"
          variant="secondary"
          block
          disabled={state === 'busy'}
          onClick={() => {
            setState('busy');
            setError(null);
            void joinFromRoomAction({
              roomId: props.roomId,
              nickname: props.nickname,
              avatar: { kind: 'preset', presetId: props.avatar },
            })
              .then((result) => {
                if (result.ok) {
                  rememberCrews();
                  setState({ crewId: result.value.crewId });
                } else {
                  setError(errorText(result.error));
                  setState('offer');
                }
              })
              .catch(() => {
                setError(errorText('state.error.title'));
                setState('offer');
              });
          }}
        >
          {tc('crew.join.go')}
        </Button>
        <Button
          type="button"
          variant="ghost"
          block
          onClick={() => {
            setState('later');
          }}
        >
          {tc('crew.offer.later')}
        </Button>
      </div>
    </section>
  );
}

/**
 * C9 · Share the steal: when the crown changed hands, any player of the match can share it. Names
 * stay off unless ticked; the link carries no ids.
 */
function ShareSteal({
  gameId,
  showToast,
}: {
  gameId: string;
  showToast: ResultsCrewProps['showToast'];
}) {
  const tickId = useId();
  const [kind, setKind] = useState<'claimed' | 'stolen' | null>(null);
  const [showNames, setShowNames] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let current = true;
    crownMomentAction({ gameId })
      .then((result) => {
        if (!current || !result.ok || !result.value) return;
        const moved = result.value.kind;
        if (moved === 'claimed' || moved === 'stolen') setKind(moved);
      })
      .catch(() => {
        // No share offer this time.
      });
    return () => {
      current = false;
    };
  }, [gameId]);

  if (!kind) return null;

  async function share() {
    setBusy(true);
    try {
      const result = await shareStealAction({ gameId, showNames });
      if (!result.ok) {
        showToast(errorText(result.error), 'error');
        return;
      }
      const url = `${window.location.origin}/s/${result.value.token}`;
      const text = tc('crown.shareText');
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ text, url });
          return;
        } catch {
          // Cancelled, or not allowed here: copy instead.
        }
      }
      await navigator.clipboard.writeText(`${text} ${url}`);
      showToast(tc('crown.shareCopied'));
    } catch {
      showToast(errorText('state.error.title'), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={styles.card} aria-labelledby="share-title">
      <CrownIcon className={styles.crown} />
      <h2 id="share-title" className="sr-only">
        {kind === 'stolen' ? tc('crown.share') : tc('crown.shareClaim')}
      </h2>
      <label className={styles.tick} htmlFor={tickId}>
        <input
          id={tickId}
          type="checkbox"
          checked={showNames}
          onChange={(event) => {
            setShowNames(event.target.checked);
          }}
        />
        <span>
          {tc('crown.showNames')}
          <small>{tc('crown.showNamesHint')}</small>
        </span>
      </label>
      <Button
        type="button"
        block
        disabled={busy}
        onClick={() => {
          void share();
        }}
      >
        <Share2 aria-hidden="true" />
        {kind === 'stolen' ? tc('crown.share') : tc('crown.shareClaim')}
      </Button>
    </section>
  );
}
