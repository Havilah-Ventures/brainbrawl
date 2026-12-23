'use client';

import { X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef } from 'react';
import { Button } from '@/components/ui/button';
import styles from './crew.module.css';

/**
 * A sheet over the crew screens (design guide §20, C6): the native modal dialog traps focus,
 * closes on Escape and returns focus to what opened it.
 */
export function Sheet({
  open,
  title,
  closeLabel,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className={styles.sheetDialog} aria-labelledby={titleId} onClose={onClose}>
      {open ? (
        <>
          <div className={styles.sheetHead}>
            <h2 id={titleId}>{title}</h2>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={closeLabel}
              onClick={onClose}
            >
              <X aria-hidden="true" />
            </Button>
          </div>
          <div className={styles.sheetBody}>{children}</div>
        </>
      ) : null}
    </dialog>
  );
}
