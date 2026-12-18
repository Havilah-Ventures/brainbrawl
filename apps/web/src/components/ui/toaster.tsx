'use client';

import { CircleAlert, Info, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '@/copy';
import { cn } from '@/lib/cn';
import styles from './overlay.module.css';

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'error';
}

const SHOW_FOR_MS = 4000;

/** A short queue of toasts; each fades after four seconds. */
export function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextIdRef = useRef(0);
  const timersRef = useRef(new Set<number>());

  const dismiss = useCallback((id: number) => {
    setToasts((list) => list.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback(
    (text: string, tone: Toast['tone'] = 'info') => {
      const id = (nextIdRef.current += 1);
      setToasts((list) => [...list.slice(-2), { id, text, tone }]);
      const timer = window.setTimeout(() => {
        timersRef.current.delete(timer);
        dismiss(id);
      }, SHOW_FOR_MS);
      timersRef.current.add(timer);
    },
    [dismiss],
  );

  useEffect(() => {
    const pending = timersRef.current;
    return () => {
      for (const timer of pending) window.clearTimeout(timer);
    };
  }, []);

  return { toasts, show, dismiss };
}

/**
 * Toasts (design guide §12): a polite live region, errors as alerts. Never the only place
 * something important is said.
 */
export function Toaster({
  toasts,
  onDismiss,
}: {
  toasts: readonly Toast[];
  onDismiss: (id: number) => void;
}) {
  return (
    <ul className={styles.toasts} aria-live="polite">
      {toasts.map((toast) => (
        <li
          key={toast.id}
          className={cn(styles.toast, toast.tone === 'error' && styles.error)}
          role={toast.tone === 'error' ? 'alert' : 'status'}
        >
          {toast.tone === 'error' ? (
            <CircleAlert aria-hidden="true" />
          ) : (
            <Info aria-hidden="true" />
          )}
          <span>{toast.text}</span>
          <button
            type="button"
            className={styles.dismiss}
            aria-label={t('toast.dismiss')}
            onClick={() => {
              onDismiss(toast.id);
            }}
          >
            <X aria-hidden="true" />
          </button>
        </li>
      ))}
    </ul>
  );
}
