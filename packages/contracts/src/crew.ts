import { z } from 'zod';
import { NicknameInput } from './actions.ts';
import { Avatar } from './avatar.ts';
import { CREW_CODE_PATTERN } from './crew-code.ts';

// Crews (ADR-0033, design guide §20): what the crew screens send. The browser is never trusted:
// the server parses each input, and the database checks membership and ownership again.

export { CREW_CODE_LENGTH, isCrewCode, normaliseCrewCodeInput } from './crew-code.ts';

export const CrewCode = z.string().regex(CREW_CODE_PATTERN);
export type CrewCode = z.infer<typeof CrewCode>;
export const CrewId = z.uuid();
export const MemberId = z.uuid();

/** A crew's name as typed: trimmed, 2 to 24 characters. The nickname filter checks it too. */
export const CrewName = z
  .string()
  .max(64)
  .transform((name) => name.trim().replace(/\s+/g, ' '))
  .pipe(z.string().min(2).max(24));

/** crown@v1's defence deadlines, in days. */
export const DeadlineDays = z.union([z.literal(7), z.literal(14)]);
export type DeadlineDays = z.infer<typeof DeadlineDays>;

export const CreateCrewInput = z.strictObject({
  name: z.string().max(64),
  deadlineDays: DeadlineDays,
  nickname: NicknameInput,
  avatar: Avatar,
});
export const PreviewCrewInput = z.strictObject({ code: z.string().max(32) });
export const JoinCrewInput = z.strictObject({
  code: z.string().max(32),
  nickname: NicknameInput,
  avatar: Avatar,
});
export const CrewInput = z.strictObject({ crewId: CrewId });
export const RenameCrewInput = z.strictObject({ crewId: CrewId, name: z.string().max(64) });
export const SetDeadlineInput = z.strictObject({ crewId: CrewId, deadlineDays: DeadlineDays });
export const MemberInput = z.strictObject({ crewId: CrewId, memberId: MemberId });
export const RenameMemberInput = z.strictObject({
  crewId: CrewId,
  memberId: MemberId,
  nickname: NicknameInput,
});
/** A rejoin link's secret: 32 base64url characters, carried after the # so no log sees it. */
export const RejoinToken = z.string().regex(/^[A-Za-z0-9_-]{32}$/);
export const RejoinInput = z.strictObject({ token: RejoinToken });
/** The crown moment of a finished game (design guide §20, C9). */
export const CrownMomentInput = z.strictObject({ gameId: z.uuid() });
