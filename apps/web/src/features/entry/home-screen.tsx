import type { AvatarId } from '@quizcrown/contracts';
import { UserRound } from 'lucide-react';
import Link from 'next/link';
import { AvatarPortrait } from '@/components/brand/avatar-portrait';
import { Logo } from '@/components/brand/logo';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { CrewHomeBanner } from '@/features/crew/home-banner';
import { SoloCard } from '@/features/solo/solo-card';
import { cn } from '@/lib/cn';
import styles from './home.module.css';
import { ResumeBanner } from './resume-banner';

const CREW: readonly { id: AvatarId; size: number; className: string | undefined }[] = [
  { id: 'fizz', size: 76, className: styles.m1 },
  { id: 'mochi', size: 88, className: styles.m2 },
  { id: 'spark', size: 118, className: styles.m3 },
  { id: 'hoot', size: 88, className: styles.m4 },
  { id: 'pip', size: 76, className: styles.m5 },
];

/**
 * Screen 1: start or join a game in one tap. With the Daily on, Home leads with it and the rooms
 * move under it (design guide §6, Phase B).
 */
export function HomeScreen({ daily = false, crews = false }: { daily?: boolean; crews?: boolean }) {
  return (
    <main className="relative mx-auto flex min-h-dvh w-full max-w-content flex-col gap-4 px-4 pt-14 pb-6">
      {/* Design guide §19, A1: the way to Your progress. Home never asks anyone to sign in. */}
      <Button
        asChild
        variant="ghost"
        size="icon"
        className="absolute top-3 right-4"
        aria-label={t('account.open')}
      >
        <Link href="/account" prefetch={false}>
          <UserRound aria-hidden="true" />
        </Link>
      </Button>
      <ResumeBanner />
      <div className="mt-4.5 grid justify-items-center gap-2.5">
        <h1 className="text-[clamp(1.375rem,7vw,1.75rem)]">
          <Logo />
        </h1>
        <p className="max-w-[26ch] text-center font-display text-[0.8125rem] leading-[1.2] font-bold tracking-[0.08em] text-balance text-accent-electric uppercase">
          {t('home.tagline')}
        </p>
      </div>

      <div className={styles.crew} aria-hidden="true">
        {CREW.map(({ id, size, className }) => (
          <AvatarPortrait
            key={id}
            id={id}
            size={size}
            decorative
            className={cn(styles.member, className)}
          />
        ))}
      </div>

      <div className="mt-auto grid gap-3">
        {/* C1 (design guide §20): only for crew members, above the Daily. */}
        {crews ? <CrewHomeBanner /> : null}
        {daily ? (
          <>
            <Button asChild variant="primary" size="lg" block>
              <Link href="/daily">{t('home.daily.play')}</Link>
            </Button>
            <SoloCard />
            <p className="type-caption mt-2 text-center text-text-secondary">
              {t('home.daily.friends')}
            </p>
            {/* The same pair as the Daily screen: purple is solo's, so both are outlined. */}
            <div className="grid grid-cols-2 gap-3">
              <Button asChild variant="ghost" block className="whitespace-nowrap">
                <Link href="/host">{t('daily.home.create')}</Link>
              </Button>
              <Button asChild variant="ghost" block className="whitespace-nowrap">
                <Link href="/join">{t('daily.home.join')}</Link>
              </Button>
            </div>
          </>
        ) : (
          <>
            <Button asChild variant="primary" size="lg" block>
              <Link href="/host">{t('home.create')}</Link>
            </Button>
            <Button asChild variant="secondary" size="lg" block>
              <Link href="/join">{t('home.join')}</Link>
            </Button>
            <SoloCard />
          </>
        )}
        <p className="type-caption text-center text-text-muted">
          {t('home.fine')}
          {' · '}
          <Link className="text-text-secondary underline" href="/how-to-play">
            {t('home.howTo')}
          </Link>
          {' · '}
          <Link className="text-text-secondary underline" href="/privacy">
            {t('home.privacy')}
          </Link>
          {' · '}
          <Link className="text-text-secondary underline" href="/terms">
            {t('home.terms')}
          </Link>
          {' · '}
          <Link className="text-text-secondary underline" href="/news?from=home">
            {t('home.news')}
          </Link>
        </p>
      </div>
    </main>
  );
}
