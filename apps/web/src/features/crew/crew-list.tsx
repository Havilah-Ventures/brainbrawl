import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { tc } from '@/copy/crew';
import type { CrewSummary } from '@/server/commands/crew';
import { CrewAvatar, CrownIcon } from './parts';
import styles from './crew.module.css';

function status(crew: CrewSummary): string {
  switch (crew.crown.kind) {
    case 'none':
      return tc('crew.status.none');
    case 'upForGrabs':
      return tc('crew.status.grabs');
    case 'held':
      return crew.crown.holder.isMe
        ? tc('crew.status.youHold')
        : tc('crew.status.holds', { holder: crew.crown.holder.nickname });
  }
}

/**
 * Your crews, on Your progress (design guide §20, C1): each crew with who holds its crown, most
 * urgent first; then Start a crew and Join a crew. Rendered on the server.
 */
export function CrewList({ crews }: { crews: readonly CrewSummary[] }) {
  return (
    <section className="grid gap-2" aria-labelledby="your-crews">
      <h2 id="your-crews" className={styles.sectionTitle}>
        {tc('crew.list.title')}
      </h2>
      {crews.map((crew) => (
        <Link key={crew.crewId} className={styles.crewLink} href={`/c/${crew.crewId}`}>
          {crew.crown.kind === 'held' ? (
            <CrewAvatar avatar={crew.crown.holder.avatar} size={36} crowned />
          ) : (
            <CrownIcon className={styles.go} />
          )}
          <span>
            <b>{crew.name}</b>
            <span>
              {status(crew)}
              {crew.isOwner ? ` · ${tc('crew.list.owner')}` : ''}
            </span>
          </span>
          <ChevronRight className={styles.go} aria-hidden="true" />
        </Link>
      ))}
      <div className="grid grid-cols-2 gap-2">
        <Link className={styles.link} href="/c/new">
          {tc('crew.list.start')}
        </Link>
        <Link className={styles.link} href="/c/join">
          {tc('crew.list.join')}
        </Link>
      </div>
    </section>
  );
}
