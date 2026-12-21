/**
 * Sends one pre-account funnel step to the anonymous counter. Kept apart from `funnel.ts` because it
 * imports no Firebase: the landing pages use it too (src/site/keepSourceTag.ts), and their only
 * script must stay small. The body is the step's name and, for the steps counted per source, the tag
 * this device arrived with; nothing else (no address, device or id).
 */
import { getStoredAttribution } from '../../data/attribution';
import type { MarketingSource } from '../../config/marketingSources';
import { isFunnelSourceEvent, type FunnelEvent } from './events';

/** A method of the owner-stats function file (see api/_lib/funnelCounter.ts): Vercel Hobby allows 12 functions */
export const FUNNEL_URL = '/api/owner-stats';

/**
 * Never waits for the network, and a failure is ignored: counting must never get in a child's way.
 * `src` is the tag to count under; by default the one this device stored (a page that has just read
 * the link passes it, so a blocked storage still counts the right tag).
 */
export function postFunnelEvent(event: FunnelEvent, send: typeof fetch = fetch, src?: MarketingSource): void {
  try {
    void send(FUNNEL_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(isFunnelSourceEvent(event) ? { event, src: src ?? getStoredAttribution().src } : { event }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // A browser without fetch keepalive support: skip the count
  }
}
