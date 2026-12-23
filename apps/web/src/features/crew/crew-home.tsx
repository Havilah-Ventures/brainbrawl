'use client';

import { MoreHorizontal } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { ScreenHeader } from '@/components/ui/screen-header';
import { tc } from '@/copy/crew';
import { formatPoints } from '@/lib/format';
import type { CrewHome, CrewMemberShown } from '@/server/commands/crew';
import { CrownCard } from './crown-card';
import { CrewAvatar, CrownIcon } from './parts';
import { Sheet } from './sheet';
import { reignText } from './time';
import { rememberCrews } from './crew-flag';
import styles from './crew.module.css';

// Loaded when first opened, so the crew home arrives light (design guide §20: under 35 KB).
const InviteSheet = dynamic(() => import('./invite-sheet').then((m) => m.InviteSheet));
const OwnerSheet = dynamic(() => import('./owner-sheet').then((m) => m.OwnerSheet));
const LeaveSheet = dynamic(() => import('./owner-sheet').then((m) => m.LeaveSheet));

type Open = 'invite' | 'settings' | { member: CrewMemberShown } | null;

/** C5 · Crew home (design guide §20): the crown, the members ranked, invite and history. */
export function CrewHomeScreen({
  crew: loaded,
  origin,
  inviteFirst,
}: {
  crew: CrewHome;
  origin: string;
  /** Just started: open the invite at once. */
  inviteFirst: boolean;
}) {
  const [crew, setCrew] = useState(loaded);
  const [open, setOpen] = useState<Open>(inviteFirst ? 'invite' : null);
  const crownedId = crew.crown.kind === 'held' ? crew.crown.holder.memberId : null;
  const close = () => {
    setOpen(null);
  };
  // Shown once: a reload or a shared address doesn't open the invite again.
  useEffect(() => {
    if (inviteFirst) window.history.replaceState(null, '', window.location.pathname);
  }, [inviteFirst]);
  // This phone is in a crew: Home shows its banner (C1).
  useEffect(() => {
    rememberCrews();
  }, []);

  return (
    <div className="flex flex-1 flex-col gap-4">
      <ScreenHeader
        title={crew.name}
        back="/account"
        action={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={tc('crew.home.settings')}
            onClick={() => {
              setOpen('settings');
            }}
          >
            <MoreHorizontal aria-hidden="true" />
          </Button>
        }
      />

      <CrownCard crown={crew.crown} loadedAt={crew.now} />
      {crew.liveRoomCode ? (
        <Button asChild size="lg" block>
          <Link href={`/join/${crew.liveRoomCode}`}>
            {tc('crew.home.joinMatch', { code: crew.liveRoomCode })}
          </Link>
        </Button>
      ) : crew.crownsOn ? (
        <Button asChild size="lg" block>
          <Link
            href={`/host?${new URLSearchParams({ crew: crew.crewId, name: crew.name }).toString()}`}
          >
            {tc('crew.home.play')}
          </Link>
        </Button>
      ) : (
        <p className={styles.lead}>{tc('crew.home.soon')}</p>
      )}

      <section className="grid gap-2" aria-labelledby="members">
        <h2 id="members" className={styles.sectionTitle}>
          {tc('crew.home.members')}
        </h2>
        <ol className={styles.rank}>
          {crew.members.map((member, i) => (
            <li key={member.memberId}>
              <button
                type="button"
                className={styles.row}
                onClick={() => {
                  setOpen({ member });
                }}
              >
                <span className={styles.place}>{i + 1}</span>
                <CrewAvatar
                  avatar={member.avatar}
                  size={36}
                  crowned={member.memberId === crownedId}
                />
                <span className={styles.who}>
                  <b>
                    {member.nickname}
                    {member.isMe ? <span className={styles.tag}>{tc('crew.home.you')}</span> : null}
                  </b>
                  <span>
                    {tc('crew.home.record', {
                      games: formatPoints(member.gamesPlayed),
                      points: formatPoints(member.totalPoints),
                    })}
                  </span>
                </span>
                {member.crownsWon > 0 ? (
                  <span className={styles.crowns}>
                    <CrownIcon />
                    <span aria-hidden="true">{member.crownsWon}</span>
                    <span className="sr-only">
                      {member.crownsWon === 1
                        ? tc('crew.home.crownsOne')
                        : tc('crew.home.crowns', { n: member.crownsWon })}
                    </span>
                  </span>
                ) : (
                  <span />
                )}
              </button>
            </li>
          ))}
        </ol>
      </section>

      <div className="mt-auto grid gap-3">
        <Button
          type="button"
          variant="secondary"
          size="lg"
          block
          onClick={() => {
            setOpen('invite');
          }}
        >
          {tc('crew.home.invite')}
        </Button>
        <Link className={styles.link} href={`/c/${crew.crewId}/history`}>
          {tc('crew.home.history')}
        </Link>
      </div>

      {open === 'invite' ? (
        <InviteSheet
          open
          crewName={crew.name}
          link={`${origin}/c/join/${crew.inviteCode}`}
          code={crew.inviteCode}
          onClose={close}
        />
      ) : null}
      <MemberSheet member={typeof open === 'object' && open ? open.member : null} onClose={close} />
      {open !== 'settings' ? null : crew.isOwner ? (
        <OwnerSheet open crew={crew} origin={origin} onChange={setCrew} onClose={close} />
      ) : (
        <LeaveSheet
          open
          crew={crew}
          holds={crew.crown.kind !== 'none' && crew.crown.holder.isMe}
          onClose={close}
        />
      )}
    </div>
  );
}

/** A member's record (design guide §20, C5): wins, average, crowns, steals, defences, longest reign. */
function MemberSheet({ member, onClose }: { member: CrewMemberShown | null; onClose: () => void }) {
  const facts = member
    ? [
        [tc('crew.member.games'), formatPoints(member.gamesPlayed)],
        [tc('crew.member.wins'), formatPoints(member.wins)],
        [
          tc('crew.member.average'),
          member.gamesPlayed > 0
            ? formatPoints(Math.round(member.totalPoints / member.gamesPlayed))
            : tc('crew.member.none'),
        ],
        [tc('crew.member.crowns'), formatPoints(member.crownsWon)],
        [tc('crew.member.steals'), formatPoints(member.steals)],
        [tc('crew.member.defences'), formatPoints(member.defences)],
        [
          tc('crew.member.longest'),
          member.longestReignMs > 0 ? reignText(member.longestReignMs) : tc('crew.member.none'),
        ],
      ]
    : [];
  return (
    <Sheet
      open={member !== null}
      title={member ? tc('crew.member.title', { name: member.nickname }) : ''}
      closeLabel={tc('crew.member.close')}
      onClose={onClose}
    >
      <dl className={styles.facts}>
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </Sheet>
  );
}
