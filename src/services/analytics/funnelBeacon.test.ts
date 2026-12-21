import { describe, expect, it, vi } from 'vitest';
import { FUNNEL_URL, postFunnelEvent } from './funnelBeacon';

/** The JSON body of the send's call number `call` */
const bodyOf = (send: ReturnType<typeof vi.fn>, call = 0) => JSON.parse(((send.mock.calls[call] as unknown[])[1] as RequestInit).body as string);

describe('postFunnelEvent', () => {
  it('sends a landing view with the tag the page just read', () => {
    const send = vi.fn(async () => new Response(null, { status: 204 }));
    postFunnelEvent('landing_parents_view', send as never, 'wa-parents');
    expect(send).toHaveBeenCalledWith(FUNNEL_URL, expect.objectContaining({ method: 'POST', keepalive: true }));
    expect(bodyOf(send)).toEqual({ event: 'landing_parents_view', src: 'wa-parents' });
  });

  it("falls back to the device's stored tag, and sends no tag for a step not counted per source", () => {
    const send = vi.fn(async () => new Response(null, { status: 204 }));
    postFunnelEvent('landing_kids_view', send as never);
    postFunnelEvent('signup_started', send as never, 'qr');
    expect(bodyOf(send)).toEqual({ event: 'landing_kids_view', src: 'direct' });
    expect(bodyOf(send, 1)).toEqual({ event: 'signup_started' });
  });

  it('never throws when the request fails', () => {
    const send = vi.fn(async () => {
      throw new Error('offline');
    });
    expect(() => postFunnelEvent('landing_parents_view', send as never)).not.toThrow();
  });
});
