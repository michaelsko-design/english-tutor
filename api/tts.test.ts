import { describe, expect, it, vi } from 'vitest';
import { handleTtsRequest } from './tts';
import { createRateLimiter } from './_lib/rateLimit';
import { TTS_AUDIO_VERSION, buildLiveTtsQuery } from '../src/services/tts/ttsText';

// The sign-in check has its own tests below; the others run with it off
const ENV = { AZURE_SPEECH_KEY: 'secret', AZURE_SPEECH_REGION: 'westeurope', TTS_AUTH: 'off' };
const AUTH_ENV = { AZURE_SPEECH_KEY: 'secret', AZURE_SPEECH_REGION: 'westeurope' };
const request = (query: string) => new Request(`https://app.test/api/tts?${query}`);
const canonical = (text: string, voice: 'female' | 'he-female' = 'female', speed: 'normal' | 'slow' = 'normal') =>
  new Request(`https://app.test/api/tts${buildLiveTtsQuery(text, voice, speed)}`);

describe('handleTtsRequest sign-in check', () => {
  const audio = () => vi.fn(async () => new Response(new Uint8Array([1]), { status: 200 }));
  const withToken = (token: string) => {
    const req = canonical('hello');
    return new Request(req.url, { headers: { 'X-Firebase-Token': token } });
  };

  it('refuses a request without a token before calling Azure', async () => {
    const fetchImpl = audio();
    const response = await handleTtsRequest(canonical('hello'), AUTH_ENV, fetchImpl as typeof fetch, async () => true);
    expect(response.status).toBe(401);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('refuses a token that does not verify', async () => {
    const fetchImpl = audio();
    const response = await handleTtsRequest(withToken('bad'), AUTH_ENV, fetchImpl as typeof fetch, async () => false);
    expect(response.status).toBe(401);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('serves a signed-in learner, checking the token against the project', async () => {
    const fetchImpl = audio();
    const verify = vi.fn(async () => true);
    const response = await handleTtsRequest(
      withToken('good'),
      { ...AUTH_ENV, FIREBASE_PROJECT_ID: 'my-project' },
      fetchImpl as typeof fetch,
      verify
    );
    expect(response.status).toBe(200);
    expect(verify).toHaveBeenCalledWith('good', 'my-project');
  });
});

describe('handleTtsRequest rate limit', () => {
  const audio = () => vi.fn(async () => new Response(new Uint8Array([1]), { status: 200 }));
  /** A token whose payload names the uid; the signature is not checked here (the verifier is stubbed) */
  const tokenFor = (uid: string) => `h.${Buffer.from(JSON.stringify({ sub: uid })).toString('base64url')}.s`;
  const asLearner = (uid: string, ip?: string) =>
    new Request(canonical('hello').url, {
      headers: { 'X-Firebase-Token': tokenFor(uid), ...(ip ? { 'x-forwarded-for': ip } : {}) },
    });
  const limiters = (uidLimit: number, ipLimit: number) => ({
    isUidWithinLimit: createRateLimiter({ limit: uidLimit, windowMs: 1000, nowMs: () => 0 }),
    isIpWithinLimit: createRateLimiter({ limit: ipLimit, windowMs: 1000, nowMs: () => 0 }),
  });
  const call = (req: Request, fetchImpl: ReturnType<typeof audio>, rate: ReturnType<typeof limiters>) =>
    handleTtsRequest(req, AUTH_ENV, fetchImpl as typeof fetch, async () => true, async () => true, rate);

  it('answers 429 without calling Azure once a learner is over the cap', async () => {
    const fetchImpl = audio();
    const rate = limiters(2, 100);
    expect((await call(asLearner('uid-a'), fetchImpl, rate)).status).toBe(200);
    expect((await call(asLearner('uid-a'), fetchImpl, rate)).status).toBe(200);
    expect((await call(asLearner('uid-a'), fetchImpl, rate)).status).toBe(429);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('does not count one learner against another', async () => {
    const rate = limiters(1, 100);
    expect((await call(asLearner('uid-a'), audio(), rate)).status).toBe(200);
    expect((await call(asLearner('uid-b'), audio(), rate)).status).toBe(200);
  });

  it('limits an address that rotates through new guest accounts', async () => {
    const fetchImpl = audio();
    const rate = limiters(100, 2);
    expect((await call(asLearner('guest-1', '203.0.113.9, 10.0.0.1'), fetchImpl, rate)).status).toBe(200);
    expect((await call(asLearner('guest-2', '203.0.113.9'), fetchImpl, rate)).status).toBe(200);
    expect((await call(asLearner('guest-3', '203.0.113.9'), fetchImpl, rate)).status).toBe(429);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });
});

describe('handleTtsRequest App Check', () => {
  const audio = () => vi.fn(async () => new Response(new Uint8Array([1]), { status: 200 }));
  const withAppCheck = (token?: string) =>
    new Request(canonical('hello').url, { headers: token ? { 'X-Firebase-AppCheck': token } : {} });
  const ON_ENV = { ...ENV, APPCHECK_ENFORCE: 'on' };

  it('ignores App Check until enforcement is on', async () => {
    const verify = vi.fn(async () => false);
    const response = await handleTtsRequest(withAppCheck(), ENV, audio() as typeof fetch, async () => true, verify);
    expect(response.status).toBe(200);
    expect(verify).not.toHaveBeenCalled();
  });

  it('refuses a missing or invalid token before calling Azure', async () => {
    const fetchImpl = audio();
    expect((await handleTtsRequest(withAppCheck(), ON_ENV, fetchImpl as typeof fetch, async () => true, async () => true)).status).toBe(401);
    expect((await handleTtsRequest(withAppCheck('bad'), ON_ENV, fetchImpl as typeof fetch, async () => true, async () => false)).status).toBe(401);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('serves a valid token, checking it against the project number', async () => {
    const verify = vi.fn(async () => true);
    const response = await handleTtsRequest(
      withAppCheck('good'),
      { ...ON_ENV, FIREBASE_PROJECT_NUMBER: '42' },
      audio() as typeof fetch,
      async () => true,
      verify
    );
    expect(response.status).toBe(200);
    expect(verify).toHaveBeenCalledWith('good', '42');
  });
});

describe('handleTtsRequest', () => {
  it('rejects text the online voice does not read', async () => {
    const fetchImpl = vi.fn();
    const response = await handleTtsRequest(request('a=1&v=female&s=normal&t=%D7%A9%D7%9C%D7%95%D7%9D'), ENV, fetchImpl);
    expect(response.status).toBe(400);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('reads Hebrew only with the Hebrew voice, and English only with the English voices', async () => {
    const fetchImpl = vi.fn(async () => new Response(new Uint8Array([7]), { status: 200 }));
    expect((await handleTtsRequest(canonical('כל הכבוד, נועה!', 'he-female'), ENV, fetchImpl as typeof fetch)).status).toBe(200);
    expect((await handleTtsRequest(canonical('hello', 'he-female'), ENV, fetchImpl as typeof fetch)).status).toBe(400);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('rejects an unknown voice or speed', async () => {
    expect((await handleTtsRequest(request('a=1&v=robot&s=normal&t=hi'), ENV)).status).toBe(400);
    expect((await handleTtsRequest(request('a=1&v=female&s=fast&t=hi'), ENV)).status).toBe(400);
  });

  it('rejects any spelling but the canonical one, so the CDN cache cannot be busted', async () => {
    const fetchImpl = vi.fn();
    for (const query of [
      'a=1&v=female&s=normal&t=hello&x=1',
      'v=female&a=1&s=normal&t=hello',
      'a=1&v=female&s=normal&t=hello%20%20world',
      'a=0&v=female&s=normal&t=hello',
    ]) {
      expect((await handleTtsRequest(request(query), ENV, fetchImpl)).status).toBe(400);
    }
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("accepts text with an apostrophe after URL parsing rewrites it", async () => {
    const fetchImpl = vi.fn(async () => new Response(new Uint8Array([1]), { status: 200 }));
    const text = "Hi! After school I'm going (maybe) to the park?";
    const response = await handleTtsRequest(canonical(text), ENV, fetchImpl as typeof fetch);
    expect(response.status).toBe(200);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it('accepts any percent-encoding of the canonical text (platforms rewrite it)', async () => {
    const fetchImpl = vi.fn(async () => new Response(new Uint8Array([1]), { status: 200 }));
    const head = `a=${TTS_AUDIO_VERSION}&v=female&s=normal`;
    for (const query of [`${head}&t=Hi!%20there`, `${head}&t=Hi%21%20there`, `${head}&t=Hi!+there`]) {
      expect((await handleTtsRequest(request(query), ENV, fetchImpl as typeof fetch)).status).toBe(200);
    }
  });

  it('answers 503 without a key, and never caches it', async () => {
    const response = await handleTtsRequest(canonical('hello'), { TTS_AUTH: 'off' });
    expect(response.status).toBe(503);
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });

  it('returns MP3 audio that no shared cache keeps, since the text may be something a learner typed', async () => {
    const fetchImpl = vi.fn(async () => new Response(new Uint8Array([9, 9]), { status: 200 }));
    const response = await handleTtsRequest(canonical('hello', 'female', 'slow'), ENV, fetchImpl as typeof fetch);
    expect(response.status).toBe(200);
    expect(response.headers.get('Content-Type')).toBe('audio/mpeg');
    expect(response.headers.get('Cache-Control')).toBe('private, no-store');
    expect((await response.arrayBuffer()).byteLength).toBe(2);
  });

  it('passes on a quota error and hides other failures', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const quota = vi.fn(async () => new Response('', { status: 429 }));
    expect((await handleTtsRequest(canonical('hello'), ENV, quota as typeof fetch)).status).toBe(429);
    const broken = vi.fn(async () => new Response('', { status: 500 }));
    expect((await handleTtsRequest(canonical('hello'), ENV, broken as typeof fetch)).status).toBe(502);
  });
});
