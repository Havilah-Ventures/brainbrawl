import type { AvatarId } from '@quizcrown/contracts';
import { AVATAR_IDS } from '@quizcrown/contracts/avatars';

// What this device remembers (design guide §13.3): the last name and avatar. Only on the device;
// checked on the way back in, since storage can hold anything. Checked by hand, not with a schema
// library, so Your progress stays light. The last room is in last-room.ts.

const PROFILE_KEY = 'qc.profile';

export interface Profile {
  nickname: string;
  avatar: AvatarId;
}

const AVATAR_SET: ReadonlySet<string> = new Set(AVATAR_IDS);

function isProfile(value: unknown): value is Profile {
  if (typeof value !== 'object' || value === null) return false;
  const { nickname, avatar } = value as Record<string, unknown>;
  return (
    typeof nickname === 'string' &&
    nickname.length <= 64 &&
    typeof avatar === 'string' &&
    AVATAR_SET.has(avatar)
  );
}

function read(key: string): Profile | null {
  try {
    const raw = window.localStorage.getItem(key);
    const value: unknown = raw === null ? null : JSON.parse(raw);
    return isProfile(value) ? { nickname: value.nickname, avatar: value.avatar } : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Private browsing or a full disk: remembering is a convenience, never a requirement.
  }
}

export const loadProfile = () => read(PROFILE_KEY);
export const saveProfile = (profile: Profile) => {
  write(PROFILE_KEY, profile);
};
