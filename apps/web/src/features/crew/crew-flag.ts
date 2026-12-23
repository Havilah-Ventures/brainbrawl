// Whether this phone has a seat in a crew, so Home asks the server for its banner (design guide
// §20, C1) only then: a phone in no crew loads nothing new. Free of Zod and of the crew copy.

const CREWS_KEY = 'qc.crews';

export function hasCrews(): boolean {
  try {
    return window.localStorage.getItem(CREWS_KEY) === '1';
  } catch {
    return false;
  }
}

export function rememberCrews() {
  try {
    window.localStorage.setItem(CREWS_KEY, '1');
  } catch {
    // Private browsing or a full disk: the banner is a convenience, never a requirement.
  }
}

export function forgetCrews() {
  try {
    window.localStorage.removeItem(CREWS_KEY);
  } catch {
    // Nothing to forget.
  }
}
