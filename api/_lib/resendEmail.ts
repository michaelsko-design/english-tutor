/**
 * Minimal fetch-based Resend email client (https://resend.com/docs/api-reference/emails/send-email).
 * Zero new npm dependencies; no-ops cleanly when `RESEND_API_KEY` is not configured.
 */

const RESEND_API_URL = 'https://api.resend.com/emails';
const REQUEST_TIMEOUT_MS = 10_000;

export const DEFAULT_RESEND_FROM = 'מיכאל מ-EnglishVibe <michael@englishvibe.co.il>';
export const DEFAULT_RESEND_REPLY_TO = 'michael@englishvibe.co.il';

export interface ResendConfig {
  apiKey: string;
  from: string;
  replyTo: string;
}

export interface ResendEmailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
  unsubscribeUrl?: string;
}

export type ResendSendResult = { ok: true; id?: string } | { ok: false; status: number };

export function readResendConfig(env: Record<string, string | undefined>): ResendConfig | null {
  const apiKey = env.RESEND_API_KEY?.trim();
  if (!apiKey) return null;
  const from = env.RESEND_FROM?.trim() || DEFAULT_RESEND_FROM;
  const replyTo = env.RESEND_REPLY_TO?.trim() || DEFAULT_RESEND_REPLY_TO;
  return { apiKey, from, replyTo };
}

export async function sendResendEmail(
  config: ResendConfig,
  message: ResendEmailMessage,
  fetchImpl: typeof fetch = fetch
): Promise<ResendSendResult> {
  const headers: Record<string, string> = {};
  if (message.unsubscribeUrl) {
    headers['List-Unsubscribe'] = `<${message.unsubscribeUrl}>`;
    headers['List-Unsubscribe-Post'] = 'List-Unsubscribe=One-Click';
  }

  try {
    const response = await fetchImpl(RESEND_API_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: config.from,
        to: [message.to],
        reply_to: config.replyTo,
        subject: message.subject,
        html: message.html,
        text: message.text,
        ...(Object.keys(headers).length > 0 ? { headers } : {}),
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) return { ok: false, status: response.status };
    const body = (await response.json().catch(() => ({}))) as { id?: string };
    return { ok: true, ...(typeof body.id === 'string' ? { id: body.id } : {}) };
  } catch {
    return { ok: false, status: 0 };
  }
}
