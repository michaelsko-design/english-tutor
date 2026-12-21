/**
 * The landing page's only script. A family that opens `/parents/?src=ad&c=…` or the old `/home/` link that redirects there (an ad, a shared link, a
 * QR code) keeps that tag: it is stored the same way the app stores it, and the first tag wins, so
 * the page's own `?src=landing` link into the app does not replace it.
 * Then the page's opening is counted once (an anonymous daily counter per tag, services/analytics/funnelBeacon.ts),
 * so the owner sees how many families reach the page before the sign-in screen.
 */
import { captureAttribution } from '../data/attribution';
import { postFunnelEvent } from '../services/analytics/funnelBeacon';
import { landingViewEvent } from './landingView';

const { src } = captureAttribution(window.location.search);

const landingView = landingViewEvent(window.location.pathname);
if (landingView && !import.meta.env.VITEST) postFunnelEvent(landingView, fetch, src);
