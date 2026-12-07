import { useEffect, useState } from 'react';
import { marketVersion, subscribeMarket } from './market';

// Re-renders a screen whenever the live feed swaps in a fresh set of rows.
export function useMarketTick() {
  const [tick, setTick] = useState(marketVersion);
  useEffect(() => subscribeMarket(() => setTick(marketVersion())), []);
  return tick;
}
