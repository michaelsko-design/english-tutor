import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_RESEND_FROM, DEFAULT_RESEND_REPLY_TO, readResendConfig, sendResendEmail } from './resendEmail.js';

describe('readResendConfig', () => {
  it('returns null when RESEND_API_KEY is missing', () => {
    expect(readResendConfig({})).toBeNull();
    expect(readResendConfig({ RESEND_API_KEY: '   ' })).toBeNull();
  });

  it('defaults from and replyTo to michael@englishvibe.co.il', () => {
    expect(readResendConfig({ RESEND_API_KEY: 're_123' })).toEqual({
      apiKey: 're_123',
      from: DEFAULT_RESEND_FROM,
      replyTo: DEFAULT_RESEND_REPLY_TO,
    });
  });

  it('respects custom RESEND_FROM and RESEND_REPLY_TO', () => {
    expect(
      readResendConfig({
        RESEND_API_KEY: 're_123',
        RESEND_FROM: 'Test <test@example.com>',
        RESEND_REPLY_TO: 'reply@example.com',
      })
    ).toEqual({
      apiKey: 're_123',
      from: 'Test <test@example.com>',
      replyTo: 'reply@example.com',
    });
  });
});

describe('sendResendEmail', () => {
  it('posts JSON with Bearer auth, reply_to, and List-Unsubscribe headers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ id: 'email_1' }), { status: 200 }));

    const result = await sendResendEmail(
      { apiKey: 're_key', from: DEFAULT_RESEND_FROM, replyTo: DEFAULT_RESEND_REPLY_TO },
      {
        to: 'parent@example.com',
        subject: 'שלום',
        html: '<p>היי</p>',
        text: 'היי',
        unsubscribeUrl: 'https://englishvibe.co.il/api/streak-reminder?unsubscribe=tok',
      },
      fetchMock as unknown as typeof fetch
    );

    expect(result).toEqual({ ok: true, id: 'email_1' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer re_key');
    const parsed = JSON.parse(String(init.body));
    expect(parsed.from).toBe(DEFAULT_RESEND_FROM);
    expect(parsed.reply_to).toBe(DEFAULT_RESEND_REPLY_TO);
    expect(parsed.to).toEqual(['parent@example.com']);
    expect(parsed.headers['List-Unsubscribe']).toBe('<https://englishvibe.co.il/api/streak-reminder?unsubscribe=tok>');
    expect(parsed.headers['List-Unsubscribe-Post']).toBe('List-Unsubscribe=One-Click');
  });

  it('returns ok: false on HTTP error or network failure', async () => {
    const errFetch = vi.fn().mockResolvedValue(new Response('bad', { status: 429 }));
    const res1 = await sendResendEmail(
      { apiKey: 're_key', from: DEFAULT_RESEND_FROM, replyTo: DEFAULT_RESEND_REPLY_TO },
      { to: 'p@example.com', subject: 's', html: 'h', text: 't' },
      errFetch as unknown as typeof fetch
    );
    expect(res1).toEqual({ ok: false, status: 429 });

    const netFetch = vi.fn().mockRejectedValue(new Error('timeout'));
    const res2 = await sendResendEmail(
      { apiKey: 're_key', from: DEFAULT_RESEND_FROM, replyTo: DEFAULT_RESEND_REPLY_TO },
      { to: 'p@example.com', subject: 's', html: 'h', text: 't' },
      netFetch as unknown as typeof fetch
    );
    expect(res2).toEqual({ ok: false, status: 0 });
  });
});
