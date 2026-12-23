import Link from 'next/link';
import { ScreenHeader } from '@/components/ui/screen-header';
import { tp, type PageKey } from '@/copy/server';
import styles from './privacy.module.css';

const SECTIONS: readonly {
  title: PageKey;
  body: PageKey;
  link?: { href: string; label: PageKey };
}[] = [
  { title: 'terms.who.title', body: 'terms.who.body' },
  { title: 'terms.free.title', body: 'terms.free.body' },
  { title: 'terms.kind.title', body: 'terms.kind.body' },
  { title: 'terms.fair.title', body: 'terms.fair.body' },
  { title: 'terms.questions.title', body: 'terms.questions.body' },
  { title: 'terms.ours.title', body: 'terms.ours.body' },
  { title: 'terms.testing.title', body: 'terms.testing.body' },
  { title: 'terms.asis.title', body: 'terms.asis.body' },
  {
    title: 'terms.privacy.title',
    body: 'terms.privacy.body',
    link: { href: '/privacy', label: 'terms.privacy.link' },
  },
  {
    title: 'terms.ask.title',
    body: 'terms.ask.body',
    link: { href: 'mailto:info@havilahtec.com', label: 'terms.ask.link' },
  },
];

/**
 * Terms of use in plain words (ADR-0034), laid out as the privacy page.
 * LEGAL REVIEW: these terms must be reviewed by a lawyer before the public launch (ADR-0034);
 * the governing law and dispute terms are left to that review.
 */
export function Terms() {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <ScreenHeader title={tp('terms.title')} back="/" />
      <p className={styles.intro}>{tp('terms.intro')}</p>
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
      <p className={styles.updated}>{tp('terms.updated')}</p>
    </div>
  );
}
