'use client';

import { Share2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { tc } from '@/copy/crew';
import { QrCode } from '@/features/lobby/qr-code';
import { Sheet } from './sheet';
import styles from './crew.module.css';

/** The invite: the link to share, the 8-character code and a QR code (design guide §20, C5). */
export function InviteSheet({
  open,
  crewName,
  link,
  code,
  onClose,
}: {
  open: boolean;
  crewName: string;
  link: string;
  code: string;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);
  async function share() {
    const text = tc('crew.invite.text', { link });
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      // Closed the share sheet, or no clipboard: the code and QR are still on screen.
    }
  }
  return (
    <Sheet
      open={open}
      title={tc('crew.invite.title', { crew: crewName })}
      closeLabel={tc('crew.invite.close')}
      onClose={onClose}
    >
      <p className={styles.lead}>{tc('crew.invite.how')}</p>
      <p
        className={styles.code}
        aria-label={tc('crew.invite.code', { code: code.split('').join(' ') })}
      >
        {code}
      </p>
      <QrCode value={link} label={tc('crew.invite.qr')} className={styles.qr} />
      <Button type="button" size="lg" block onClick={() => void share()}>
        <Share2 aria-hidden="true" />
        {tc('crew.invite.share')}
      </Button>
      <p role="status" className={styles.lead}>
        {copied ? tc('crew.invite.copied') : ''}
      </p>
    </Sheet>
  );
}
