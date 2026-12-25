'use client';

import { Maximize, Minimize, Volume2, VolumeX } from 'lucide-react';
import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { t } from '@/copy';
import { tv } from '@/copy/tv';
import { clientEnv } from '@/env';
import { errorText } from '@/features/entry/error-text';
import { QrCode } from '@/features/lobby/qr-code';
import { installSoundUnlock, setSoundOn, soundOn, subscribeSound } from '@/lib/sound';
import { ensureSignedIn } from '@/lib/supabase-browser';
import { useWakeLock } from '@/lib/wake-lock';
import {
  leaveScreenAction,
  redeemScreenLinkAction,
  screenCodeAction,
  screenStatusAction,
} from './actions';
import styles from './tv.module.css';

// The game's screens load once the TV is paired: pairing stays light on a TV's browser.
const TvRoom = dynamic(() => import('./tv-room').then((m) => m.TvRoom));

/** How often the pairing screen asks whether the host has paired it. */
const STATUS_MS = 2000;
/** `--tv-scale` is the stage's width over this: 2.5 at 1920, 1.67 at 1280 (design guide §21). */
const SCALE_BASE_PX = 768;
const DIGITS = [0, 1, 2, 3] as const;

/** Keeps `--tv-scale` on the stage in step with its width, so every size follows the screen. */
function useTvScale() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const stage = ref.current;
    if (!stage) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      // The whole stage, padding included: the padding is in em, so it must not feed the scale.
      const width = entry.borderBoxSize[0]?.inlineSize ?? entry.contentRect.width;
      const scale = Math.max(1, width / SCALE_BASE_PX);
      stage.style.setProperty('--tv-scale', scale.toFixed(3));
    });
    observer.observe(stage);
    return () => {
      observer.disconnect();
    };
  }, []);
  return ref;
}

type Phase =
  | { at: 'starting' }
  | { at: 'pairing'; code: string; expiresAt: number; ended: boolean; error: string | null }
  | { at: 'watching'; room: string };

/** Where the screen goes next: its room if the host has paired it, else a fresh code. */
async function nextPhase(ended: boolean): Promise<Phase> {
  try {
    await ensureSignedIn();
    const status = await screenStatusAction();
    if (status.ok && status.value) return { at: 'watching', room: status.value };
    const shown = await screenCodeAction();
    return shown.ok
      ? { at: 'pairing', ...shown.value, ended, error: null }
      : { at: 'pairing', code: '', expiresAt: 0, ended, error: errorText(shown.error) };
  } catch {
    return { at: 'pairing', code: '', expiresAt: 0, ended, error: errorText('state.error.title') };
  }
}

/** A one-time pairing link from the host (a laptop): straight to the room, or a code if it's spent. */
async function redeemed(token: string): Promise<Phase> {
  try {
    await ensureSignedIn();
    const result = await redeemScreenLinkAction({ token });
    if (result.ok) return { at: 'watching', room: result.value.code };
  } catch {
    // Fall through to a code.
  }
  return nextPhase(false);
}

/**
 * The big screen (ADR-0035, design guide §21): T1 pairing, then the room. It signs in anonymously
 * like a phone; the host's phone pairs it, and it watches until the room ends or the host lets go.
 */
export function TvApp() {
  const [phase, setPhase] = useState<Phase>({ at: 'starting' });
  const stage = useTvScale();
  useWakeLock(true);

  useEffect(() => installSoundUnlock(), []);

  // Sign in, open a pairing link if there is one, else show a code.
  const pairing = useCallback((ended: boolean) => {
    void nextPhase(ended).then(setPhase);
  }, []);

  useEffect(() => {
    const token = window.location.hash.slice(1);
    // The secret stays out of the address bar and of history once read.
    if (token) window.history.replaceState(null, '', window.location.pathname);
    void (token ? redeemed(token) : nextPhase(false)).then(setPhase);
  }, []);

  // While pairing: ask whether the host has paired this screen, and renew the code when it ends.
  const waiting = phase.at === 'pairing';
  const expiresAt = phase.at === 'pairing' ? phase.expiresAt : 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = window.setInterval(() => {
      void screenStatusAction().then((status) => {
        if (status.ok && status.value) setPhase({ at: 'watching', room: status.value });
        else if (expiresAt > 0 && Date.now() > expiresAt) pairing(false);
      });
    }, STATUS_MS);
    return () => {
      window.clearInterval(timer);
    };
  }, [waiting, expiresAt, pairing]);

  return (
    <main className={styles.tv}>
      <div ref={stage} className={styles.stage}>
        <Corner
          onDisconnect={
            phase.at === 'watching'
              ? () => {
                  void leaveScreenAction().finally(() => {
                    pairing(false);
                  });
                }
              : undefined
          }
        />
        {phase.at === 'watching' ? (
          <TvRoom
            code={phase.room}
            onEnded={() => {
              pairing(true);
            }}
          />
        ) : phase.at === 'pairing' ? (
          <Pairing code={phase.code} ended={phase.ended} error={phase.error} />
        ) : (
          <p className={styles.center} role="status">
            {tv('tv.pair.wait')}
          </p>
        )}
      </div>
    </main>
  );
}

/** T1: the code and a QR code the host's phone scans. */
function Pairing({ code, ended, error }: { code: string; ended: boolean; error: string | null }) {
  const origin = clientEnv().NEXT_PUBLIC_SITE_URL ?? window.location.origin;
  return (
    <div className={styles.split}>
      <div className={styles.pairText}>
        <p className={styles.wordmark}>{t('app.name')}</p>
        {ended ? <p className={styles.muted}>{tv('tv.pair.ended')}</p> : null}
        <h1 className={styles.m}>{tv('tv.pair.title')}</h1>
        {code ? (
          <p
            className={styles.digits}
            aria-label={tv('tv.pair.code', { code: code.split('').join(' ') })}
          >
            {DIGITS.map((place) => (
              <span key={place} aria-hidden="true">
                {code[place]}
              </span>
            ))}
          </p>
        ) : null}
        {error ? (
          <p className={styles.muted} role="alert">
            {error}
          </p>
        ) : null}
        <p className={styles.muted}>{tv('tv.pair.how')}</p>
      </div>
      {code ? (
        <QrCode
          value={`${origin}/tv/pair/${code}`}
          label={tv('tv.pair.qr')}
          className={styles.qr}
        />
      ) : null}
    </div>
  );
}

/** Mute, full screen and Disconnect, always in the top right (design guide §21). */
function Corner({ onDisconnect }: { onDisconnect: (() => void) | undefined }) {
  const on = useSyncExternalStore(subscribeSound, soundOn, () => true);
  const [full, setFull] = useState(false);
  useEffect(() => {
    const change = () => {
      setFull(document.fullscreenElement !== null);
    };
    document.addEventListener('fullscreenchange', change);
    return () => {
      document.removeEventListener('fullscreenchange', change);
    };
  }, []);
  return (
    <div className={styles.corner}>
      <button
        type="button"
        aria-pressed={!on}
        aria-label={on ? tv('tv.mute') : tv('tv.unmute')}
        onClick={() => {
          setSoundOn(!on);
        }}
      >
        {on ? <Volume2 aria-hidden="true" /> : <VolumeX aria-hidden="true" />}
      </button>
      <button
        type="button"
        aria-label={full ? tv('tv.exitFullscreen') : tv('tv.fullscreen')}
        onClick={() => {
          if (document.fullscreenElement) void document.exitFullscreen();
          else void document.documentElement.requestFullscreen().catch(() => undefined);
        }}
      >
        {full ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
      </button>
      {onDisconnect ? (
        <button type="button" className={styles.text} onClick={onDisconnect}>
          {tv('tv.disconnect')}
        </button>
      ) : null}
    </div>
  );
}
