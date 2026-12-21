import type { RoomSnapshot } from '@quizcrown/contracts';
import { X } from 'lucide-react';
import { AvatarPortrait } from '@/components/brand/avatar-portrait';
import { t } from '@/copy';
import { MAX_PLAYERS } from '@/features/entry/limits';
import { cn } from '@/lib/cn';
import styles from './lobby.module.css';

type Player = RoomSnapshot['players'][number];

interface PlayerGridProps {
  players: readonly Player[];
  meId: string;
  hostId: string | null;
  online: ReadonlySet<string>;
  /** Given to the host: a remove button on everyone else. */
  onRemove?: (player: Player) => void;
}

/** Who's here (design guide §12 player card). Status is always in words, never colour alone. */
export function PlayerGrid({ players, meId, hostId, online, onRemove }: PlayerGridProps) {
  const emptySlots = players.length < MAX_PLAYERS ? 3 - (players.length % 3) : 0;
  return (
    <ul className={styles.players}>
      {players.map((player) => {
        const you = player.id === meId;
        const host = player.id === hostId;
        const offline = !online.has(player.id);
        const [tag, tagClass] = offline
          ? [t('lobby.reconnecting'), styles.tagOffline]
          : you && host
            ? [t('lobby.youHost'), styles.tagYou]
            : you
              ? [t('lobby.you'), styles.tagYou]
              : host
                ? [t('lobby.host'), styles.tagHost]
                : [t('lobby.ready'), undefined];
        return (
          <li key={player.id} className={cn(styles.player, you && styles.isYou)}>
            <AvatarPortrait id={player.avatar.presetId} size={56} decorative offline={offline} />
            <span className={styles.name}>{player.nickname}</span>
            <span className={cn(styles.playerTag, tagClass)}>{tag}</span>
            {onRemove && !you ? (
              <button
                type="button"
                className={styles.remove}
                aria-label={t('lobby.remove', { name: player.nickname })}
                onClick={() => {
                  onRemove(player);
                }}
              >
                <span>
                  <X aria-hidden="true" />
                </span>
              </button>
            ) : null}
          </li>
        );
      })}
      {Array.from({ length: emptySlots }, (_, slot) => (
        <li key={`empty-${String(slot)}`} className={cn(styles.player, styles.empty)}>
          {t('lobby.waiting')}
        </li>
      ))}
    </ul>
  );
}
