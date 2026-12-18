'use client';

import { useEffect, useId, useRef } from 'react';
import { Button } from './button';
import styles from './overlay.module.css';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  body: string;
  cancelLabel: string;
  confirmLabel: string;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * A confirm step for actions that can't be undone (remove, leave). The native modal dialog
 * traps focus, closes on Escape and returns focus to where it was opened.
 */
export function ConfirmDialog({
  open,
  title,
  body,
  cancelLabel,
  confirmLabel,
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const bodyId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onClose={onCancel}
    >
      <h2 id={titleId}>{title}</h2>
      <p id={bodyId}>{body}</p>
      <div className={styles.actions}>
        {/* eslint-disable-next-line jsx-a11y/no-autofocus -- the safe choice gets focus */}
        <Button type="button" variant="ghost" autoFocus onClick={onCancel}>
          {cancelLabel}
        </Button>
        <Button type="button" variant="danger" disabled={busy} aria-busy={busy} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}
