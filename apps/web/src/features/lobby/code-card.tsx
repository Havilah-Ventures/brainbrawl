'use client';

import { Copy, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { t } from '@/copy';
import { clientEnv } from '@/env';
import { inviteLink } from '@/lib/invite';
import styles from './lobby.module.css';
import { QrCode } from './qr-code';

interface CodeCardProps {
  code: string;
  onNotice: (text: string) => void;
}

/** The host's code card: the biggest thing on screen, to read out or scan (design guide §13.5). */
export function CodeCard({ code, onNotice }: CodeCardProps) {
  // Always the permanent address, even when the host opened one of Vercel's per-deploy ones,
  // which friends can't open. Each way of passing it on is marked, to count new players per share.
  const origin = clientEnv().NEXT_PUBLIC_SITE_URL ?? window.location.origin;

  async function copy(text: string, notice: string) {
    try {
      await navigator.clipboard.writeText(text);
      onNotice(notice);
    } catch {
      // Clipboard refused (no permission, insecure page): the code is on screen to read out.
    }
  }

  async function invite() {
    const shareData = {
      title: t('app.name'),
      text: t('lobby.shareText', { code }),
      url: inviteLink(origin, code, 'share'),
    };
    if ('share' in navigator && navigator.canShare(shareData)) {
      try {
        await navigator.share(shareData);
      } catch {
        // Closing the share sheet is not an error.
      }
      return;
    }
    await copy(inviteLink(origin, code, 'link'), t('toast.linkCopied'));
  }

  return (
    <section className={styles.codeCard} aria-labelledby="room-code-label">
      <div>
        <h2 id="room-code-label" className={styles.codeLabel}>
          {t('lobby.code.label')}
        </h2>
        <p className={styles.codeValue} aria-label={code.replace(/(.)(?=.)/g, '$1 ')}>
          {code}
        </p>
        <div className={styles.codeButtons}>
          <Button type="button" variant="ghost" onClick={() => void copy(code, t('toast.copied'))}>
            <Copy aria-hidden="true" />
            {t('lobby.copy')}
          </Button>
          <Button type="button" variant="secondary" onClick={() => void invite()}>
            <Share2 aria-hidden="true" />
            {t('lobby.share')}
          </Button>
        </div>
      </div>
      <QrCode value={inviteLink(origin, code, 'qr')} label={t('lobby.qr', { code })} />
    </section>
  );
}
