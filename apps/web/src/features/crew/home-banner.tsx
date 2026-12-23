'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { CrewBanner } from '@/server/commands/crew';
import { forgetCrews, hasCrews } from './crew-flag';
import styles from './home-banner.module.css';

/**
 * C1 · Home, for crew members (design guide §20): the most urgent crew's crown, above the Daily.
 * Home stays a static page: only a phone that has joined a crew asks, and the server writes the
 * words, so Home carries no crew copy.
 */
export function CrewHomeBanner() {
  const [banner, setBanner] = useState<CrewBanner | null>(null);
  useEffect(() => {
    if (!hasCrews()) return;
    let current = true;
    const abort = new AbortController();
    fetch('/c/banner', { cache: 'no-store', signal: abort.signal })
      .then((response) =>
        response.ok ? (response.json() as Promise<CrewBanner | null>) : undefined,
      )
      .then((found) => {
        if (!current || found === undefined) return;
        // Left every crew, or moved: forget, so Home stops asking.
        if (found === null) forgetCrews();
        setBanner(found);
      })
      .catch(() => {
        // Offline: no banner this time.
      });
    return () => {
      current = false;
      abort.abort();
    };
  }, []);

  if (!banner) return null;
  return (
    <Link href={`/c/${banner.crewId}`} className={styles.banner}>
      <span className={styles.bannerFace}>
        {banner.crowned || !banner.avatar ? <BannerCrown /> : null}
        {/* The portrait's own image, without AvatarPortrait: Home renders on the server, and
            bringing it to the phone would add its class helpers to Home's budget. */}
        {banner.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element -- fixed SVGs need no optimisation
          <img
            className={styles.bannerAvatar}
            src={`/avatars/${banner.avatar}.svg`}
            alt=""
            width={44}
            height={44}
          />
        ) : null}
      </span>
      <span className={styles.bannerText}>
        <b>{banner.title}</b>
        {banner.sub ? <span>{banner.sub}</span> : null}
      </span>
    </Link>
  );
}

/** The crown, as on the podium: decorative, the words say who holds it. */
function BannerCrown() {
  return (
    <svg viewBox="0 0 24 16" aria-hidden="true">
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
