import { ROOM_CODE_LENGTH, normaliseRoomCodeInput } from '@quizcrown/contracts';
import type { Metadata } from 'next';
import { PageShell } from '@/components/ui/page-shell';
import { crewsEnabled, dailyEnabled } from '@/env';
import { RoomScreen } from '@/features/lobby/room-screen';
import { settingsOptions } from '@/server/ruleset';

/** A room is private to its players: never in search results (ADR-0034). */
export const metadata: Metadata = { robots: { index: false, follow: false } };

/** The room: everything from the lobby to the final results lives here (docs/tech/01#why-one-room-route-p2). */
export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <PageShell>
      <RoomScreen
        code={normaliseRoomCodeInput(code).slice(0, ROOM_CODE_LENGTH)}
        options={settingsOptions()}
        daily={dailyEnabled()}
        crews={crewsEnabled()}
      />
    </PageShell>
  );
}
