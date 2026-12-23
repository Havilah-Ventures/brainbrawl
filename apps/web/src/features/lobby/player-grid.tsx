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
  /** A crown match (design guide §20, C8): who is in the crew, and who holds the crown. */
  crown?: RoomSnapshot['room']['crown'];
}

/** Who's here (design guide §12 player card). Status is always in words, never colour alone. */
export function PlayerGrid({ players, meId, hostId, online, onRemove, crown }: PlayerGridProps) {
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
        const holds = crown?.holderPlayerId === player.id;
        const guest = crown !== undefined && !crown.members.includes(player.id);
        return (
          <li key={player.id} className={cn(styles.player, you && styles.isYou)}>
            {holds ? <LobbyCrown /> : null}
            <AvatarPortrait id={player.avatar.presetId} size={56} decorative offline={offline} />
            <span className={styles.name}>{player.nickname}</span>
            <span className={cn(styles.playerTag, tagClass)}>{tag}</span>
            {holds ? (
              <span className={cn(styles.playerTag, styles.tagHost)}>
                {t('lobby.crown.holder')}
              </span>
            ) : guest ? (
              <span className={styles.playerTag}>{t('lobby.crown.guest')}</span>
            ) : null}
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

/** The crown on the holder's card: decorative, the words "Holds the crown" say it. */
function LobbyCrown() {
  return (
    <svg className={styles.cardCrown} viewBox="0 0 24 16" aria-hidden="true">
      <path
        d="M2 5l5 4 5-8 5 8 5-4-2 10H4z"
        fill="#FFC53D"
        stroke="#060918"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
