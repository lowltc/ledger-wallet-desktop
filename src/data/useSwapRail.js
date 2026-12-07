import { useEffect, useState } from 'react';
import { getSwapRail, setSwapPeriod, startSwapFeed, subscribeSwapRail } from './swap-live';

// Starts the rail feed once per window and re-renders on every refresh. The
// period is part of the subscription: the feed caches 1D/1W/1M independently.
export function useSwapRail(period = '1D') {
  const [rail, setRail] = useState(getSwapRail);
  useEffect(() => {
    startSwapFeed();
    setSwapPeriod(period);
    setRail(getSwapRail());
    return subscribeSwapRail(setRail);
  }, [period]);
  return rail;
}
