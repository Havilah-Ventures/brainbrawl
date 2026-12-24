import Link from 'next/link';
import { ScreenHeader } from '@/components/ui/screen-header';
import { tp, type PageKey } from '@/copy/server';
import styles from './privacy.module.css';

const SECTIONS: readonly {
  title: PageKey;
  body: PageKey;
  link?: { href: string; label: PageKey };
}[] = [
  { title: 'privacy.keep.title', body: 'privacy.keep.body' },
  { title: 'privacy.feedback.title', body: 'privacy.feedback.body' },
  { title: 'privacy.room.title', body: 'privacy.room.body' },
  { title: 'privacy.delete.title', body: 'privacy.delete.body' },
  { title: 'privacy.phone.title', body: 'privacy.phone.body' },
  { title: 'privacy.move.title', body: 'privacy.move.body' },
  { title: 'privacy.account.title', body: 'privacy.account.body' },
  { title: 'privacy.crews.title', body: 'privacy.crews.body' },
  { title: 'privacy.screens.title', body: 'privacy.screens.body' },
  {
    title: 'privacy.news.title',
    body: 'privacy.news.body',
    link: { href: '/news?from=privacy', label: 'privacy.news.link' },
  },
  { title: 'privacy.services.title', body: 'privacy.services.body' },
  { title: 'privacy.kids.title', body: 'privacy.kids.body' },
  {
    title: 'privacy.ask.title',
    body: 'privacy.ask.body',
    link: { href: 'mailto:info@havilahtec.com', label: 'privacy.ask.link' },
  },
];

/**
 * Privacy (design guide §13.1c): what we keep and for how long, as ADR-0006 and ADR-0009 set it,
 * and the mailing list of ADR-0019.
 */
export function Privacy() {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <ScreenHeader title={tp('privacy.title')} back="/" />
      <p className={styles.intro}>{tp('privacy.intro')}</p>
      {SECTIONS.map(({ title, body, link }) => (
        <section key={title} className={styles.section}>
          <h2>{tp(title)}</h2>
          <p>{tp(body)}</p>
          {link ? (
            <p>
              <Link className="underline" href={link.href}>
                {tp(link.label)}
              </Link>
            </p>
          ) : null}
        </section>
      ))}
      <p className={styles.updated}>
        {tp('privacy.updated')}
        {' · '}
        <Link className="underline" href="/terms">
          {tp('privacy.terms')}
        </Link>
      </p>
    </div>
  );
}
