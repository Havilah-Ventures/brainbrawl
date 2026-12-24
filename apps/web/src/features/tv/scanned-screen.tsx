'use client';

import { MonitorUp } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useSyncExternalStore } from 'react';
import { Button } from '@/components/ui/button';
import { StateScreen } from '@/components/ui/state-screen';
import { t } from '@/copy';
import { tv } from '@/copy/tv';
import { loadLastRoom } from '@/features/entry/last-room';

const noSubscription = () => () => undefined;

/** Sends the host's phone back to its room with the screen's code, or says to open a room first. */
export function ScannedScreen({ code }: { code: string }) {
  const router = useRouter();
  // Undefined until the phone's storage can be read (never on the server).
  const room = useSyncExternalStore(noSubscription, loadLastRoom, () => undefined);
  useEffect(() => {
    if (room) router.replace(`/r/${room}?screen=${code}`);
  }, [room, code, router]);
  if (room !== null) {
    return (
      <p className="m-auto" role="status">
        {tv('tv.pair.linking')}
      </p>
    );
  }
  return (
    <StateScreen icon={MonitorUp} title={tv('tv.scan.title')} body={tv('tv.scan.none')}>
      <Button asChild size="lg" block>
        <Link href="/host">{t('home.create')}</Link>
      </Button>
    </StateScreen>
  );
}
