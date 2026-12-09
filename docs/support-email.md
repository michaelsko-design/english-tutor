# Support email setup (support@englishvibe.co.il)

How the support address works, so it can be checked, moved or recovered. **No passwords or recovery codes here.**

## What the public DNS shows (checked 2026-12-09)
- `MX`: `mx1.improvmx.com` (10), `mx2.improvmx.com` (20): mail for `@englishvibe.co.il` is received by **ImprovMX**, an email-forwarding service.
- `SPF` (TXT): `v=spf1 include:spf.improvmx.com ~all`: only ImprovMX's servers may send as `@englishvibe.co.il`.
- So `support@` is not a mailbox of its own: ImprovMX forwards it to a Gmail account (the "EnglishVibe Google account", backlog Completed).

## Fill in (owner)
| What | Value |
| --- | --- |
| Gmail account the mail is forwarded to | The owner's personal Gmail (checked in ImprovMX 2026-12-09), not the separate EnglishVibe Google account. Aliases: `support@` and a catch-all `*@` both forward there |
| ImprovMX account (sign-in email, plan) | _fill in_ |
| How replies are sent as `support@` | _e.g. Gmail "Send mail as" through ImprovMX SMTP (`smtp.improvmx.com`)_ |
| Domain registrar for `englishvibe.co.il` | _fill in_ |
| Where the DNS records are managed | _fill in_ |
| Two-step sign-in on: Gmail / ImprovMX / registrar | Gmail: _fill in_ / ImprovMX: on (authenticator app, 2026-12-09) / registrar: _fill in_ |

## Privacy
ImprovMX and Gmail carry parents' emails (including cancellation and refund requests), so both are listed as processors in the privacy notice (`src/config/privacyNotice.ts`, `PRIVACY_VERSION` 2026-12-09) and in `docs/legal/database-definition.md` section 4. Keep ImprovMX's DPA with the others (section 5).

## If something changes
Moving the mail elsewhere (e.g. Google Workspace) changes the `MX` and `SPF` records and the processor list: update the privacy notice (bump `PRIVACY_VERSION`), `database-definition.md` and this file.
