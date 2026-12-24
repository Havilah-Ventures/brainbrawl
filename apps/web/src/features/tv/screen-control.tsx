'use client';

import type { RoomSnapshot } from '@quizcrown/contracts';
import { Check, Copy, MonitorUp, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import overlayStyles from '@/components/ui/overlay.module.css';
import { SwitchRow } from '@/components/ui/switch-row';
import { tv } from '@/copy/tv';
import { clientEnv } from '@/env';
import { errorText } from '@/features/entry/error-text';
import {
  createScreenLinkAction,
  pairScreenAction,
  setButtonsOnlyAction,
  unpairScreenAction,
} from './actions';
import styles from './screen-control.module.css';

interface ScreenControlProps {
  snapshot: RoomSnapshot;
  showToast: (text: string, tone?: 'info' | 'error') => void;
  /** A code the host's phone scanned off the TV (`?screen=`): the sheet opens with it filled in. */
  scannedCode?: string | undefined;
}

/**
 * P2 · Show on a big screen (design guide §21), for the host in the lobby: type the TV's 4 digits,
 * or copy a one-time link for a laptop; then "Screen connected", Disconnect and Buttons only.
 */
export function ScreenControl({ snapshot, showToast, scannedCode }: ScreenControlProps) {
  const roomId = snapshot.room.id;
  const screens = snapshot.room.screen?.ids ?? [];
  const buttonsOnly = snapshot.room.screen?.buttonsOnly ?? false;
  const [open, setOpen] = useState(scannedCode !== undefined);
  const [code, setCode] = useState(scannedCode ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const codeId = useId();
  const site = `${new URL(clientEnv().NEXT_PUBLIC_SITE_URL ?? window.location.origin).host}/tv`;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  async function pair(value: string) {
    setBusy(true);
    setError(null);
    try {
      const result = await pairScreenAction({ roomId, code: value });
      if (result.ok) {
        setCode('');
        setOpen(false);
        showToast(tv('screen.connected'));
      } else {
        setError(errorText(result.error));
      }
    } catch {
      setError(errorText('state.error.title'));
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    setBusy(true);
    try {
      const result = await createScreenLinkAction({ roomId });
      if (!result.ok) {
        showToast(errorText(result.error), 'error');
        return;
      }
      const origin = clientEnv().NEXT_PUBLIC_SITE_URL ?? window.location.origin;
      await navigator.clipboard.writeText(`${origin}/tv#${result.value.token}`);
      showToast(tv('screen.copied'));
    } catch {
      showToast(errorText('state.error.title'), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function run(action: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true);
    try {
      const result = await action();
      if (!result.ok) showToast(errorText('state.error.title'), 'error');
    } catch {
      showToast(errorText('state.error.title'), 'error');
    } finally {
      setBusy(false);
    }
  }

  const full = screens.length >= 2;

  return (
    <>
      {screens.length > 0 ? (
        <button
          type="button"
          className={styles.chip}
          onClick={() => {
            setOpen(true);
          }}
        >
          <Check aria-hidden="true" />
          {screens.length === 1 ? tv('screen.connected') : tv('screen.connectedTwo')}
        </button>
      ) : (
        <Button
          type="button"
          variant="secondary"
          block
          onClick={() => {
            setOpen(true);
          }}
        >
          <MonitorUp aria-hidden="true" />
          {tv('screen.show')}
        </Button>
      )}

      <dialog
        ref={dialogRef}
        className={`${overlayStyles.dialog} ${styles.sheet}`}
        aria-labelledby={titleId}
        onClose={() => {
          setOpen(false);
        }}
      >
        <div className={styles.head}>
          <h2 id={titleId}>{tv('screen.title')}</h2>
          <button
            type="button"
            className={styles.close}
            aria-label={tv('screen.close')}
            onClick={() => {
              setOpen(false);
            }}
          >
            <X aria-hidden="true" />
          </button>
        </div>

        {screens.length > 0 ? (
          <ul className={styles.screens}>
            {screens.map((id, i) => (
              <li key={id}>
                <span>
                  <Check aria-hidden="true" />
                  {tv('screen.connected')}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => {
                    void run(() => unpairScreenAction({ roomId, screenId: id }));
                  }}
                >
                  {tv('screen.disconnect', { n: i + 1 })}
                </Button>
              </li>
            ))}
          </ul>
        ) : null}

        {full ? (
          <p className={styles.note}>{tv('screen.full')}</p>
        ) : (
          <form
            className={styles.pair}
            onSubmit={(event) => {
              event.preventDefault();
              if (/^[0-9]{4}$/.test(code)) void pair(code);
            }}
          >
            <p className={styles.note}>{tv('screen.open', { site })}</p>
            <label htmlFor={codeId} className={styles.label}>
              {screens.length > 0 ? tv('screen.add') : tv('screen.enter')}
            </label>
            <input
              id={codeId}
              className={styles.code}
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]{4}"
              maxLength={4}
              value={code}
              aria-invalid={error !== null}
              onChange={(event) => {
                setError(null);
                setCode(event.target.value.replace(/[^0-9]/g, '').slice(0, 4));
              }}
            />
            {error ? (
              <p className={styles.error} role="alert">
                {error}
              </p>
            ) : null}
            <Button type="submit" block disabled={busy || code.length !== 4}>
              {tv('screen.pair')}
            </Button>
            <button
              type="button"
              className={styles.link}
              disabled={busy}
              onClick={() => {
                void copyLink();
              }}
            >
              <Copy aria-hidden="true" />
              {tv('screen.copy')}
            </button>
          </form>
        )}

        <SwitchRow
          label={tv('screen.buttonsOnly')}
          detail={tv('screen.buttonsOnlyNote')}
          checked={buttonsOnly}
          onChange={(on) => {
            void run(() => setButtonsOnlyAction({ roomId, on }));
          }}
        />
      </dialog>
    </>
  );
}
