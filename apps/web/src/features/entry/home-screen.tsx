import { getImageProps } from 'next/image';
import Link from 'next/link';
import { LinkGrid, type LinkGridItem } from '@/components/room/link-grid';
import { TopBar } from '@/components/room/top-bar';
import { t } from '@/copy';
import { tr } from '@/copy/room';
import { tp } from '@/copy/server';
import styles from './home.module.css';
import { HomeCorner, HomeDaily, HomePlaque } from './home-live';
import { ResumeBanner } from './resume-banner';

const NUMBERS = [
  tp('home.number.zero'),
  tp('home.number.one'),
  tp('home.number.two'),
  tp('home.number.three'),
  tp('home.number.four'),
  tp('home.number.five'),
  tp('home.number.six'),
  tp('home.number.seven'),
] as const;

/**
 * The scene, art-directed: the phone picture below 1024 px and the desk picture from there, so
 * a phone never downloads both (ADR-0043). It is the page's main image, fetched first.
 */
function Scene() {
  const common = { alt: '', sizes: '100vw', quality: 80 } as const;
  const {
    props: { srcSet: desk },
  } = getImageProps({
    ...common,
    src: '/brand/crown-room/scene-desk.webp',
    width: 1800,
    height: 1125,
  });
  const {
    props: { srcSet: phone, ...img },
  } = getImageProps({
    ...common,
    src: '/brand/crown-room/scene-phone.webp',
    width: 780,
    height: 1160,
    sizes: '(min-width: 480px) 480px, 100vw',
  });
  return (
    <picture>
      <source media="(min-width: 1024px)" srcSet={desk} sizes="100vw" />
      <source srcSet={phone} />
      {/* eslint-disable-next-line jsx-a11y/alt-text -- alt="" comes from getImageProps: decorative */}
      <img {...img} className={styles.sceneImage} fetchPriority="high" loading="eager" />
    </picture>
  );
}

/**
 * Home (ADR-0043): the crown on its stand, whose plaque names the holder of this phone's most
 * urgent crown; one headline; one gold button; then the other ways in as words. A static page:
 * what this phone knows (today's score, its crew) swaps in after the first paint.
 */
export function HomeScreen({ daily = false, crews = false }: { daily?: boolean; crews?: boolean }) {
  const links: LinkGridItem[] = [
    ...(daily ? [{ href: '/host', label: tp('home.links.host') }] : []),
    { href: '/join', label: tp('home.links.join') },
    ...(crews ? [{ href: '/c', label: tp('home.links.crews') }] : []),
    { href: '/solo', label: tp('home.links.solo') },
  ];
  const linkClass = styles.cornerLink ?? '';

  return (
    <main className={styles.home}>
      <div className={styles.top}>
        <TopBar
          home={null}
          end={
            <div className={styles.corner}>
              <Link href="/how-to-play" className={`${linkClass} ${styles.deskOnly}`}>
                {t('home.howTo')}
              </Link>
              <HomeCorner
                streak={tp('home.streak')}
                progress={t('account.open')}
                linkClass={linkClass}
              />
            </div>
          }
        />
      </div>

      <div className={styles.scene}>
        <Scene />
        <HomePlaque
          crews={crews}
          caption={tr('plaque.belongsTo')}
          blank={tr('plaque.blank')}
          className={styles.plaque}
        />
      </div>

      <div className={styles.content}>
        <ResumeBanner />
        {daily ? (
          <HomeDaily
            copy={{
              headline: tp('home.headline'),
              note: tp('home.note'),
              play: t('home.daily.play'),
              named: tp('home.played.named'),
              plain: tp('home.played.plain'),
              playedNote: tp('home.played.note'),
              challenge: tp('home.played.challenge'),
              numbers: NUMBERS,
            }}
          >
            <p className={styles.lead}>{tp('home.lead')}</p>
          </HomeDaily>
        ) : (
          <>
            <h1 className={styles.headline}>{t('home.tagline')}</h1>
            <Link href="/host" className={styles.gold}>
              {tp('home.links.host')}
            </Link>
            <p className={styles.note}>{t('home.fine')}</p>
          </>
        )}
        <LinkGrid items={links} layout="auto" className={styles.links} />
        <footer className={styles.foot}>
          <Link href="/how-to-play" className={styles.phoneOnly}>
            {t('home.howTo')}
          </Link>
          <Link href="/privacy">{t('home.privacy')}</Link>
          <Link href="/terms">{t('home.terms')}</Link>
          <Link href="/news?from=home">{t('home.news')}</Link>
        </footer>
      </div>
    </main>
  );
}
