/** Two doors to the owner dashboard: `/?owner` (browser) and `/owner/` (the installable mini-app, owner/index.html) */
export const isOwnerRoute = (pathname: string, search: string): boolean =>
  /^\/owner\/?$/.test(pathname) || new URLSearchParams(search).has('owner');

/** Running as an installed app (home-screen icon), not in a browser tab */
export const isStandalone = (): boolean =>
  window.matchMedia?.('(display-mode: standalone)').matches === true ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;
