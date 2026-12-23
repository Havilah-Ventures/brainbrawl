// Too young for now (design guide §19, A5): the phone remembers it for 24 hours (`qc.age.wait`),
// so the answer isn't simply tried again. Only on this phone; the server checks every answer.

const KEY = 'qc.age.wait';
const DAY_MS = 24 * 60 * 60 * 1000;

export function waitingPurpose(now = Date.now()): string | null {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return null;
    const [purpose = '', at = ''] = raw.split('|');
    return now - Number(at) < DAY_MS ? purpose : null;
  } catch {
    return null;
  }
}

export function rememberWait(purpose: string, now: number) {
  try {
    window.localStorage.setItem(KEY, `${purpose}|${String(now)}`);
  } catch {
    // Without storage, the server still says no.
  }
}
