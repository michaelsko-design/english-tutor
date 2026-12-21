import { isFirebaseConfigured } from '../firebase';
import { isFunnelEvent, type FunnelEvent } from './events';
import { postFunnelEvent } from './funnelBeacon';

/** Off in unit tests, and when Firebase is not configured (the local no-cloud mode has no API) */
const isEnabled = (): boolean => isFirebaseConfigured && !import.meta.env.VITEST;

const sent = new Set<FunnelEvent>();

/**
 * Counts one sign-up step before an account exists. Each step is counted once per page load, never
 * waits for the network, and a failure is ignored: the funnel must never get in a child's way.
 */
export function trackFunnel(event: FunnelEvent, send: typeof fetch = fetch, enabled: boolean = isEnabled()): void {
  if (!enabled || !isFunnelEvent(event) || sent.has(event)) return;
  sent.add(event);
  postFunnelEvent(event, send);
}
