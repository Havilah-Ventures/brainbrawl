import type { Referral } from '@quizcrown/contracts';

/**
 * A room's invite link, marked with how it was passed on (ADR-0025, ADR-0028), so new players
 * per share can be measured. Only the channel is recorded: never who shared it.
 */
export function inviteLink(origin: string, code: string, via: Referral): string {
  return `${origin}/join/${code}?via=${via}`;
}
