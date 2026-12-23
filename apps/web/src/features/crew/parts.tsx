import type { AvatarId } from '@quizcrown/contracts';
import { AvatarPortrait } from '@/components/brand/avatar-portrait';
import { cn } from '@/lib/cn';
import styles from './crew.module.css';

/** The crown, as on the podium (design guide §20). Decorative: words always say who holds it. */
export function CrownIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 16" aria-hidden="true">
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

/** An avatar, wearing the crown when its owner holds it. */
export function CrewAvatar({
  avatar,
  size,
  crowned = false,
}: {
  avatar: AvatarId;
  size: number;
  crowned?: boolean;
}) {
  return (
    <span
      className={cn(styles.avatar, crowned && styles.crowned)}
      style={{ ['--s' as string]: `${String(size)}px` }}
    >
      {crowned ? <CrownIcon className={styles.avatarCrown} /> : null}
      <AvatarPortrait id={avatar} size={size} decorative />
    </span>
  );
}

/** The clock icon beside a time left. */
export function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
