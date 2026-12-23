'use client';

import { CATEGORY_IDS } from '@quizcrown/contracts/categories';
import { useState } from 'react';
import { formatPoints } from '@/lib/format';
import { useMounted } from '@/lib/use-mounted';
import styles from './solo.module.css';
import { loadBest, loadSoloSettings } from './storage';

export interface SoloLinesCopy {
  blurb: string;
  /** "Your usual: {n} questions · {topics}" */
  usual: string;
  /** "Your best: {points}" */
  best: string;
  allTopics: string;
  /** "{n} topics" */
  topics: string;
}

const fill = (template: string, vars: Record<string, string>) =>
  template.replace(/\{(\w+)\}/g, (match, name: string) => vars[name] ?? match);

/** The blurb, or "Your usual", and the best score, once this phone's storage can be read. */
export function SoloLines({ copy }: { copy: SoloLinesCopy }) {
  return useMounted() ? <StoredLines copy={copy} /> : <p className={styles.muted}>{copy.blurb}</p>;
}

function StoredLines({ copy }: { copy: SoloLinesCopy }) {
  const [settings] = useState(loadSoloSettings);
  const [best] = useState(() => loadBest(settings?.questionCount ?? 10));
  // Every topic but the opt-in one reads as "every topic".
  const all = settings && settings.categories.length >= CATEGORY_IDS.length - 1;
  const lines = [
    settings
      ? fill(copy.usual, {
          n: String(settings.questionCount),
          topics: all
            ? copy.allTopics
            : fill(copy.topics, { n: String(settings.categories.length) }),
        })
      : copy.blurb,
    best === null ? null : fill(copy.best, { points: formatPoints(best) }),
  ];
  return <p className={styles.muted}>{lines.filter(Boolean).join(' ')}</p>;
}
