// A one-shot hand-off from a market card or stock chip into the Swap route.
// Module state survives the hash navigation; the Swap screen takes it once on
// mount so a later visit does not resurrect the old prefill.
let pending = null;

export function queueSwapIntent(intent) {
  pending = intent && typeof intent === 'object' ? { ...intent } : null;
}

export function takeSwapIntent() {
  const next = pending;
  pending = null;
  return next;
}
