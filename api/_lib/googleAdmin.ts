/**
 * Server-side access to Firebase Auth with a service account, using Web Crypto and fetch only (no
 * Firebase Admin SDK, like the token checks next to it). It signs a short-lived OAuth token with the
 * service account's key and calls the Identity Toolkit admin endpoints. The key comes from the
 * `FIREBASE_SERVICE_ACCOUNT_JSON` environment variable and is never logged or sent anywhere else.
 */

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPE = 'https://www.googleapis.com/auth/cloud-platform';
const JWT_LIFETIME_S = 3600;
/** A cached access token is renewed this long before it expires */
const RENEW_MARGIN_S = 60;
/** Accounts asked about in one Auth lookup */
const LOOKUP_BATCH = 100;

export interface ServiceAccount {
  client_email: string;
  private_key: string;
}

export interface AdminDeps {
  fetchImpl?: typeof fetch;
  nowMs?: () => number;
}

export interface AccountsInfo {
  anonymousUids: Set<string>;
  createdMsByUid: Map<string, number>;
}

const GOOGLE_PROVIDER_ID = 'google.com';

export interface AuthAccountDetails {
  email: string | null;
  isAnonymous: boolean;
  /** Signs in with Google (its email is a real Google address, often a parent's) */
  isGoogle: boolean;
  createdMs: number | null;
  /** Last use: the later of the last sign-in and the last token refresh (a signed-in app refreshes about hourly while open) */
  lastActiveMs: number | null;
}

export class AdminError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

export function parseServiceAccount(json: string | undefined): ServiceAccount | null {
  if (!json) return null;
  try {
    const parsed = JSON.parse(json) as Partial<ServiceAccount>;
    if (typeof parsed.client_email !== 'string' || typeof parsed.private_key !== 'string') return null;
    return { client_email: parsed.client_email, private_key: parsed.private_key };
  } catch {
    return null;
  }
}

function base64url(input: string | ArrayBuffer): string {
  const bytes = typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(new Uint8Array(input));
  return bytes.toString('base64url');
}

async function importPrivateKey(pem: string): Promise<CryptoKey> {
  const body = pem.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '').replace(/\s+/g, '');
  return crypto.subtle.importKey(
    'pkcs8',
    Buffer.from(body, 'base64'),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

/** The signed JWT the service account exchanges for an access token. */
export async function signServiceAccountJwt(account: ServiceAccount, nowS: number): Promise<string> {
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64url(
    JSON.stringify({ iss: account.client_email, scope: SCOPE, aud: TOKEN_URL, iat: nowS, exp: nowS + JWT_LIFETIME_S })
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    await importPrivateKey(account.private_key),
    new TextEncoder().encode(`${header}.${claims}`)
  );
  return `${header}.${claims}.${base64url(signature)}`;
}

export interface AuthUserInfo {
  uid: string;
  /** Provider ids such as `password` or `google.com` */
  providerIds: string[];
  /** The sign-in email (a username account's is `<name>@peachnote.tutor.local`) */
  email?: string | null;
}

/** Returns a function that gives the service account's OAuth access token, renewed shortly before it expires. */
export function createAccessTokenProvider(account: ServiceAccount, { fetchImpl = fetch, nowMs = Date.now }: AdminDeps = {}) {
  let cached: { token: string; expiresAtMs: number } | null = null;

  return async function getAccessToken(): Promise<string> {
    if (cached && nowMs() < cached.expiresAtMs) return cached.token;
    const assertion = await signServiceAccountJwt(account, Math.floor(nowMs() / 1000));
    const response = await fetchImpl(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
    });
    if (!response.ok) throw new AdminError('Service account token request failed', response.status);
    const body = (await response.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) throw new AdminError('Service account token missing', 502);
    cached = { token: body.access_token, expiresAtMs: nowMs() + ((body.expires_in ?? JWT_LIFETIME_S) - RENEW_MARGIN_S) * 1000 };
    return body.access_token;
  };
}

/** The Firebase Auth operations the PIN reset needs. */
export function createAuthAdmin(account: ServiceAccount, projectId: string, { fetchImpl = fetch, nowMs = Date.now }: AdminDeps = {}) {
  const getAccessToken = createAccessTokenProvider(account, { fetchImpl, nowMs });

  async function call(path: string, body: unknown): Promise<Response> {
    const token = await getAccessToken();
    return fetchImpl(`https://identitytoolkit.googleapis.com/v1/projects/${projectId}/${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
  }

  return {
    /** The account's providers, or null when no such account exists. */
    async lookupUser(uid: string): Promise<AuthUserInfo | null> {
      const response = await call('accounts:lookup', { localId: [uid] });
      if (!response.ok) throw new AdminError('Auth lookup failed', response.status);
      const body = (await response.json()) as {
        users?: { localId: string; email?: string; providerUserInfo?: { providerId: string }[] }[];
      };
      const user = body.users?.[0];
      if (!user) return null;
      return { uid: user.localId, providerIds: (user.providerUserInfo ?? []).map((p) => p.providerId), email: user.email ?? null };
    },

    /** The uid of the account that signs in with this email (a username account's is `<name>@peachnote.tutor.local`), or null. */
    async lookupUidByEmail(email: string): Promise<string | null> {
      const response = await call('accounts:lookup', { email: [email] });
      if (!response.ok) throw new AdminError('Auth lookup failed', response.status);
      const body = (await response.json()) as { users?: { localId: string }[] };
      return body.users?.[0]?.localId ?? null;
    },

    /** Which of these accounts still exist (looked up 100 at a time). */
    async findExistingUids(uids: readonly string[]): Promise<Set<string>> {
      const existing = new Set<string>();
      for (let start = 0; start < uids.length; start += LOOKUP_BATCH) {
        const response = await call('accounts:lookup', { localId: uids.slice(start, start + LOOKUP_BATCH) });
        if (!response.ok) throw new AdminError('Auth lookup failed', response.status);
        const body = (await response.json()) as { users?: { localId: string }[] };
        for (const user of body.users ?? []) existing.add(user.localId);
      }
      return existing;
    },

    /** Which of these existing accounts are anonymous guests (no sign-in provider), looked up 100 at a time. */
    async findAnonymousUids(uids: readonly string[]): Promise<Set<string>> {
      const anonymous = new Set<string>();
      for (let start = 0; start < uids.length; start += LOOKUP_BATCH) {
        const response = await call('accounts:lookup', { localId: uids.slice(start, start + LOOKUP_BATCH) });
        if (!response.ok) throw new AdminError('Auth lookup failed', response.status);
        const body = (await response.json()) as { users?: { localId: string; providerUserInfo?: unknown[] }[] };
        for (const user of body.users ?? []) {
          if (!user.providerUserInfo?.length) anonymous.add(user.localId);
        }
      }
      return anonymous;
    },

    /**
     * For the owner's funnel: which of these accounts are guests, and when each account was created
     * (ms), looked up 100 at a time. An account that no longer exists is in neither.
     */
    async lookupAccounts(uids: readonly string[]): Promise<AccountsInfo> {
      const anonymousUids = new Set<string>();
      const createdMsByUid = new Map<string, number>();
      for (let start = 0; start < uids.length; start += LOOKUP_BATCH) {
        const response = await call('accounts:lookup', { localId: uids.slice(start, start + LOOKUP_BATCH) });
        if (!response.ok) throw new AdminError('Auth lookup failed', response.status);
        const body = (await response.json()) as { users?: { localId: string; providerUserInfo?: unknown[]; createdAt?: string }[] };
        for (const user of body.users ?? []) {
          if (!user.providerUserInfo?.length) anonymousUids.add(user.localId);
          const createdMs = Number(user.createdAt);
          if (Number.isFinite(createdMs) && createdMs > 0) createdMsByUid.set(user.localId, createdMs);
        }
      }
      return { anonymousUids, createdMsByUid };
    },

    /**
     * For the owner's users table: each existing account's sign-in email (a username account's is
     * `<name>@peachnote.tutor.local`), creation and last use time (ms), looked up 100 at a time.
     */
    async lookupAccountDetails(uids: readonly string[]): Promise<Map<string, AuthAccountDetails>> {
      const details = new Map<string, AuthAccountDetails>();
      const toMs = (value: unknown): number | null => {
        const ms = Number(value);
        return Number.isFinite(ms) && ms > 0 ? ms : null;
      };
      const latest = (a: number | null, b: number | null): number | null => (a === null ? b : b === null ? a : Math.max(a, b));
      for (let start = 0; start < uids.length; start += LOOKUP_BATCH) {
        const response = await call('accounts:lookup', { localId: uids.slice(start, start + LOOKUP_BATCH) });
        if (!response.ok) throw new AdminError('Auth lookup failed', response.status);
        const body = (await response.json()) as {
          users?: {
            localId: string;
            email?: string;
            providerUserInfo?: { providerId?: string }[];
            createdAt?: string;
            lastLoginAt?: string;
            /** RFC 3339, unlike the ms strings above */
            lastRefreshAt?: string;
          }[];
        };
        for (const user of body.users ?? []) {
          details.set(user.localId, {
            email: typeof user.email === 'string' ? user.email : null,
            isAnonymous: !user.providerUserInfo?.length,
            isGoogle: (user.providerUserInfo ?? []).some((provider) => provider.providerId === GOOGLE_PROVIDER_ID),
            createdMs: toMs(user.createdAt),
            lastActiveMs: latest(toMs(user.lastLoginAt), toMs(Date.parse(user.lastRefreshAt ?? ''))),
          });
        }
      }
      return details;
    },

    /** Deletes the sign-in itself. An account that is already gone counts as deleted, so a retry is safe. */
    async deleteUser(uid: string): Promise<void> {
      const response = await call('accounts:delete', { localId: uid });
      if (response.ok || response.status === 404) return;
      const body = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
      if (response.status === 400 && body.error?.message === 'USER_NOT_FOUND') return;
      throw new AdminError('Auth delete failed', response.status);
    },

    async setPassword(uid: string, password: string): Promise<void> {
      const response = await call('accounts:update', { localId: uid, password });
      if (!response.ok) throw new AdminError('Auth update failed', response.status);
    },
  };
}
