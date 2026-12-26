export interface AuthDomainInput {
  /** The domain from the build's settings (our own domain in production) */
  configuredDomain: string;
  projectId: string;
  isOwnerPage: boolean;
  isInstalledApp: boolean;
}

/**
 * The domain that serves Google's sign-in handler (`/__/auth/handler`).
 *
 * The owner dashboard in a browser tab uses Firebase's own domain. On our domain the handler is inside
 * the learner app's scope (`/`), so on a phone with that app installed Android can move Google's return
 * page into the app's window, which has no record of the sign-in ("missing initial state").
 * The installed owner app signs in by redirect, which needs the handler on our own origin.
 */
export function resolveAuthDomain({ configuredDomain, projectId, isOwnerPage, isInstalledApp }: AuthDomainInput): string {
  return isOwnerPage && !isInstalledApp ? `${projectId}.firebaseapp.com` : configuredDomain;
}
