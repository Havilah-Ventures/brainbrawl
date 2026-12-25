'use client';

import { Copy, Share2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { t } from '@/copy';
import { clientEnv } from '@/env';
import { inviteLink } from '@/lib/invite';
import styles from './lobby.module.css';
import { QrCode } from './qr-code';

interface CodeCardProps {
  code: string;
  onNotice: (text: string) => void;
}

/**
 * The room code, the hero of the host's lobby (ADR-0043): large in Bodoni, to read out; Copy and
 * Share invite as words; the QR code under it, which a tap opens full screen.
 */
export function CodeCard({ code, onNotice }: CodeCardProps) {
  // Always the permanent address, even when the host opened one of Vercel's per-deploy ones,
  // which friends can't open. Each way of passing it on is marked, to count new players per share.
  const origin = clientEnv().NEXT_PUBLIC_SITE_URL ?? window.location.origin;
  const [big, setBig] = useState(false);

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
    <section className={styles.code} aria-labelledby="room-code-label">
      <h2 id="room-code-label" className={styles.codeLabel}>
        {t('lobby.code.label')}
      </h2>
      <p className={styles.codeValue} aria-label={code.replace(/(.)(?=.)/g, '$1 ')}>
        {code}
      </p>
      <div className={styles.codeButtons}>
        <button
          type="button"
          className={styles.textButton}
          onClick={() => void copy(code, t('toast.copied'))}
        >
          <Copy aria-hidden="true" />
          {t('lobby.copy')}
        </button>
        <button type="button" className={styles.textButton} onClick={() => void invite()}>
          <Share2 aria-hidden="true" />
          {t('lobby.share')}
        </button>
      </div>
      {/* Tap for full screen: to hold up across a table or pass round (ADR-0034). */}
      <button
        type="button"
        className={styles.qrButton}
        aria-label={t('lobby.qr.open')}
        onClick={() => {
          setBig(true);
        }}
      >
        <QrCode value={inviteLink(origin, code, 'qr')} label={t('lobby.qr', { code })} />
        <span aria-hidden="true">{t('lobby.qr.tap')}</span>
      </button>
      <QrFullScreen
        open={big}
        code={code}
        value={inviteLink(origin, code, 'qr')}
        onClose={() => {
          setBig(false);
        }}
      />
    </section>
  );
}

/** The QR code as large as the screen allows, with the code under it. Any tap or Escape closes. */
function QrFullScreen({
  open,
  code,
  value,
  onClose,
}: {
  open: boolean;
  code: string;
  value: string;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions -- Escape and the Close button cover keyboards; a tap anywhere is a shortcut
    <dialog
      ref={ref}
      className={styles.qrDialog}
      aria-label={t('lobby.qr', { code })}
      onClose={onClose}
      onClick={onClose}
    >
      <p className={styles.qrScan}>{t('lobby.qr.scan')}</p>
      <QrCode value={value} label={t('lobby.qr', { code })} className={styles.qrBig} />
      <p className={styles.qrCode} aria-label={code.replace(/(.)(?=.)/g, '$1 ')}>
        {code}
      </p>
      {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the one control in the dialog */}
      <button type="button" className={styles.qrClose} autoFocus onClick={onClose}>
        <X aria-hidden="true" />
        {t('lobby.qr.close')}
      </button>
    </dialog>
  );
}
