import { ROOM_CODE_LENGTH, normaliseRoomCodeInput } from '@quizcrown/contracts';
import type { Metadata } from 'next';
import { PageShell } from '@/components/ui/page-shell';
import { crewsEnabled, dailyEnabled, tvEnabled } from '@/env';
import { RoomScreen } from '@/features/lobby/room-screen';
import { settingsOptions } from '@/server/ruleset';

/** A room is private to its players: never in search results (ADR-0034). */
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** The room: everything from the lobby to the final results lives here (docs/tech/01#why-one-room-route-p2). */
export default async function RoomPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ screen?: string | string[] }>;
}) {
  const { code } = await params;
  // A TV's pairing code, scanned off its screen (ADR-0035): the host's sheet opens with it.
  const { screen } = await searchParams;
  const tv = tvEnabled();
  const scanned =
    tv && typeof screen === 'string' && /^[0-9]{4}$/.test(screen) ? screen : undefined;
  return (
    <PageShell wide>
      <RoomScreen
        code={normaliseRoomCodeInput(code).slice(0, ROOM_CODE_LENGTH)}
        options={settingsOptions()}
        daily={dailyEnabled()}
        crews={crewsEnabled()}
        tv={tv}
        scannedScreen={scanned}
      />
    </PageShell>
  );
}
