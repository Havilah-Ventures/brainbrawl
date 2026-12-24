import { z } from 'zod';
import { Avatar } from './avatar.ts';
import { GameSettings } from './game.ts';
import { PlayerId } from './ids.ts';

// Inputs of the server commands (docs/tech/05#commands). Every server action parses its input
// with these, whatever the caller: the browser is never trusted (docs/tech/06).

/**
 * What a person typed as their name. Only the length is limited here; the server's nickname
 * filter decides the rest (shape, blocklist, reserved names) and reports one neutral error.
 */
export const NicknameInput = z.string().max(64);

/** What a person typed as the room code; the command normalises it. */
export const RoomCodeInput = z.string().max(32);

const RoomId = z.uuid();

/** Look at a room before joining it: does it exist, and which avatars are taken. */
export const PeekRoomInput = z.strictObject({ code: RoomCodeInput });
export type PeekRoomInput = z.infer<typeof PeekRoomInput>;

/**
 * How a player reached the game (ADR-0025, ADR-0028): the invite link, its QR code or the share
 * sheet, or, for a new host, the end screen of a game they played (`room`). Carried in the link
 * as `?via=`; absent when the code was typed.
 */
export const Referral = z.enum(['link', 'qr', 'share', 'room']);
export type Referral = z.infer<typeof Referral>;

export const CreateRoomInput = z.strictObject({
  settings: GameSettings,
  nickname: NicknameInput,
  avatar: Avatar,
  via: Referral.optional(),
  /** Play for the crown (ADR-0033): the crew whose crown this room plays for. */
  crewId: z.uuid().optional(),
});
export type CreateRoomInput = z.infer<typeof CreateRoomInput>;

/** Play solo (ADR-0031): a private room of one, started at once. */
export const StartSoloInput = z.strictObject({
  settings: GameSettings,
  nickname: NicknameInput,
  avatar: Avatar,
});
export type StartSoloInput = z.infer<typeof StartSoloInput>;

export const JoinRoomInput = z.strictObject({
  code: RoomCodeInput,
  nickname: NicknameInput,
  avatar: Avatar,
  via: Referral.optional(),
});
export type JoinRoomInput = z.infer<typeof JoinRoomInput>;

export const UpdateSettingsInput = z.strictObject({ roomId: RoomId, settings: GameSettings });
export type UpdateSettingsInput = z.infer<typeof UpdateSettingsInput>;

export const RemovePlayerInput = z.strictObject({ roomId: RoomId, playerId: PlayerId });
export type RemovePlayerInput = z.infer<typeof RemovePlayerInput>;

/** Leave the room, or check whether an absent host should hand over. */
export const RoomInput = z.strictObject({ roomId: RoomId });
export type RoomInput = z.infer<typeof RoomInput>;

/** Pick a team in the lobby (ADR-0037, design guide §22 R7): its slot in the room's team names. */
export const PickTeamInput = z.strictObject({ roomId: RoomId, slot: z.int().min(0).max(3) });
export type PickTeamInput = z.infer<typeof PickTeamInput>;

const RoundId = z.uuid();

/** Tap an answer: the display slot (0–3). The server stamps the time (ADR-0004). */
/**
 * Lock in an answer: a display slot, or in a closest-number round a number (ADR-0037). Exactly
 * one of them; the database checks it fits the round.
 */
export const SubmitAnswerInput = z
  .strictObject({
    roundId: RoundId,
    choice: z.int().min(0).max(3).optional(),
    value: z.number().min(-1e12).max(1e12).optional(),
  })
  .refine((a) => (a.choice === undefined) !== (a.value === undefined), {
    error: 'A choice or a number',
  });
export type SubmitAnswerInput = z.infer<typeof SubmitAnswerInput>;

/** Ask the server to close a round whose time is up. */
export const CloseRoundInput = z.strictObject({ roundId: RoundId });
export type CloseRoundInput = z.infer<typeof CloseRoundInput>;

/** The longest "best or worst moment" a player can type after a game. */
export const FEEDBACK_MOMENT_MAX = 280;

/**
 * The rating after a game (Playtest 1): how fun it was (1–5), whether they'd play again with
 * this group, and an optional moment. Private to the Quiz Crown team; deleted with the room.
 */
export const SubmitFeedbackInput = z.strictObject({
  gameId: z.uuid(),
  fun: z.int().min(1).max(5),
  playAgain: z.boolean(),
  moment: z
    .string()
    .trim()
    .max(FEEDBACK_MOMENT_MAX)
    .transform((s) => (s === '' ? null : s))
    .nullable()
    .default(null),
});
export type SubmitFeedbackInput = z.infer<typeof SubmitFeedbackInput>;

/** Why a player reports a question (ADR-0025). Copy keys: `report.reason.{reason}`. */
export const REPORT_REASONS = ['wrong', 'unclear', 'outdated', 'offensive'] as const;
export const ReportReason = z.enum(REPORT_REASONS);
export type ReportReason = z.infer<typeof ReportReason>;

/**
 * A question report after the game (ADR-0025, ADR-0030): a round of a room's game, or one question of
 * the player's own Daily. It names what was shown, never the question, and works only once the
 * answer is out. Anonymous: nothing but the reason is sent.
 */
export const ReportQuestionInput = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('round'), roundId: z.uuid(), reason: ReportReason }),
  z.strictObject({
    kind: z.literal('daily'),
    attemptId: z.uuid(),
    position: z.int().min(1).max(7),
    reason: ReportReason,
  }),
]);
export type ReportQuestionInput = z.infer<typeof ReportQuestionInput>;

/** Where a mailing-list sign-up started (ADR-0019): the links to /news carry it. */
export const NEWS_SOURCES = ['home', 'privacy', 'results'] as const;
export const NewsSource = z.enum(NEWS_SOURCES);
export type NewsSource = z.infer<typeof NewsSource>;

/** The consent wording agreed to (copy key `news.consent`). A new wording gets a new version. */
export const NEWS_CONSENT_VERSION = 'v1';

/**
 * Join the mailing list (ADR-0019). Adults only, both ticks required. `website` is a hidden field
 * that people leave empty and bots fill in. The country is checked against the country table on
 * the server.
 */
export const JoinNewsInput = z.strictObject({
  email: z.string().trim().toLowerCase().max(254).pipe(z.email()),
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .nullable()
    .default(null),
  adult: z.literal(true),
  consent: z.literal(true),
  source: NewsSource,
  website: z.string().max(200).default(''),
});
export type JoinNewsInput = z.infer<typeof JoinNewsInput>;
