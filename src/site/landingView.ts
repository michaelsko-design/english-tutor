import type { FunnelEvent } from '../services/analytics/events';

/** The landing pages whose opening is counted, by path (with or without the trailing slash or index.html) */
const LANDING_VIEW_BY_PAGE: ReadonlyArray<readonly [RegExp, FunnelEvent]> = [
  [/^\/parents(\/(index\.html)?)?$/, 'landing_parents_view'],
  [/^\/kids(\/(index\.html)?)?$/, 'landing_kids_view'],
];

/** The funnel step for opening this landing page, or null on a page that is not counted (the legal pages) */
export function landingViewEvent(pathname: string): FunnelEvent | null {
  return LANDING_VIEW_BY_PAGE.find(([pattern]) => pattern.test(pathname))?.[1] ?? null;
}
