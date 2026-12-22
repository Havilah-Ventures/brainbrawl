import { ROOM_CODE_LENGTH, normaliseRoomCodeInput } from '@quizcrown/contracts';
import { PageShell } from '@/components/ui/page-shell';
import { dailyEnabled } from '@/env';
import { RoomScreen } from '@/features/lobby/room-screen';
import { settingsOptions } from '@/server/ruleset';

/** The room: everything from the lobby to the final results lives here (docs/tech/01#why-one-room-route-p2). */
export default async function RoomPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return (
    <PageShell>
      <RoomScreen
        code={normaliseRoomCodeInput(code).slice(0, ROOM_CODE_LENGTH)}
        options={settingsOptions()}
        daily={dailyEnabled()}
      />
    </PageShell>
  );
}
