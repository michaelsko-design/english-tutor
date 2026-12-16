# Support email setup (support@englishvibe.co.il)

How the support address works, so it can be checked, moved or recovered. **No passwords or recovery codes here.**

## What the public DNS shows (checked 2026-12-09)
- `MX`: `mx1.improvmx.com` (10), `mx2.improvmx.com` (20): mail for `@englishvibe.co.il` is received by **ImprovMX**, an email-forwarding service.
- `SPF` (TXT): `v=spf1 include:spf.improvmx.com ~all`: only ImprovMX's servers may send as `@englishvibe.co.il`.
- So `support@` is not a mailbox of its own: ImprovMX forwards it to the owner's personal Gmail. There is no separate EnglishVibe Google account (owner, 2026-12-09).

## Fill in (owner)
| What | Value |
| --- | --- |
| Gmail account the mail is forwarded to | The owner's personal Gmail (checked in ImprovMX 2026-12-09). Aliases: `support@` and a catch-all `*@` both forward there |
| ImprovMX account (sign-in email, plan) | _fill in_ |
| How replies are sent as `support@` | _e.g. Gmail "Send mail as" through ImprovMX SMTP (`smtp.improvmx.com`)_ |
| Domain registrar for `englishvibe.co.il` | JetServer |
| Where the DNS records are managed | _fill in_ |
| Two-step sign-in on: Gmail / ImprovMX / registrar | All on (2026-12-09): Gmail (since 2021), ImprovMX (authenticator app), JetServer |

## Privacy
ImprovMX and Gmail carry parents' emails (including cancellation and refund requests), so both are listed as processors in the privacy notice (`src/config/privacyNotice.ts`, `PRIVACY_VERSION` 2026-12-09) and in `docs/legal/database-definition.md` section 4. Keep ImprovMX's DPA with the others (section 5).

## If something changes
Moving the mail elsewhere (e.g. Google Workspace) changes the `MX` and `SPF` records and the processor list: update the privacy notice (bump `PRIVACY_VERSION`), `database-definition.md` and this file.

## Weekly parent emails (Resend)
- **Resend account (`resend.com`):** signed up with `michael@englishvibe.co.il` (forwarded to the owner's personal Gmail via ImprovMX).
- **DNS (`englishvibe.co.il` at JetServer):** verified for **Sending only** (Enable Receiving OFF) via `TXT resend._domainkey`, `CNAME rsend`, and `CNAME send`; root `MX` (`mx1/mx2.improvmx.com`) remains untouched so replies to `michael@englishvibe.co.il` still forward through ImprovMX.
- **Sending config:** `api/_lib/resendEmail.ts` sends from `מיכאל מ-EnglishVibe <michael@englishvibe.co.il>` (`Reply-To: michael@englishvibe.co.il`) using `RESEND_API_KEY` and `EMAIL_UNSUBSCRIBE_SECRET` in Vercel environment variables (no secrets in git).
- **Privacy:** Resend is listed in `src/config/privacyNotice.ts` (`PRIVACY_VERSION` `2026-12-16`) and `docs/legal/database-definition.md` Section 4.
