import { AvatarId } from '@quizcrown/contracts';
import { z } from 'zod';

// What this device remembers (design guide §13.3): the last name and avatar. Only on the device;
// validated on the way back in, since storage can hold anything. The last room is in last-room.ts.

const PROFILE_KEY = 'qc.profile';

const Profile = z.object({ nickname: z.string().max(64), avatar: AvatarId });
export type Profile = z.infer<typeof Profile>;

function read<S extends z.ZodType>(key: string, schema: S): z.output<S> | null {
  try {
    const raw = window.localStorage.getItem(key);
    const parsed = schema.safeParse(raw === null ? null : JSON.parse(raw));
    return parsed.success ? parsed.data : null;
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

export const loadProfile = () => read(PROFILE_KEY, Profile);
export const saveProfile = (profile: Profile) => {
  write(PROFILE_KEY, profile);
};
