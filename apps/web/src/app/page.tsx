import { crewsEnabled, dailyEnabled } from '@/env';
import { HomeScreen } from '@/features/entry/home-screen';

/**
 * Home stays a static page, so it's fast everywhere: the Daily and crews switches are read when it's built,
 * and Vercel builds again whenever a setting changes.
 */
export default function HomePage() {
  return <HomeScreen daily={dailyEnabled()} crews={crewsEnabled()} />;
}
