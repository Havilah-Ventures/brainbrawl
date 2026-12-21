import { Referral } from '@quizcrown/contracts';

/**
 * A room's invite link, marked with how it was passed on (ADR-0025, ADR-0028), so new players
 * per share can be measured. Only the channel is recorded: never who shared it.
 */
export function inviteLink(origin: string, code: string, via: Referral): string {
  return `${origin}/join/${code}?via=${via}`;
}

/** How this page was reached, from its `?via=`; undefined for anything the server wouldn't accept. */
export function referralFrom(search: string): Referral | undefined {
  const via = Referral.safeParse(new URLSearchParams(search).get('via'));
  return via.success ? via.data : undefined;
}
