# Email service

Use `EmailService` to send application and authentication mail. It selects Nodemailer (SMTP) or Resend via `EMAIL_SERVICE_PROVIDER` and falls back to SMTP by default. [Service](index.ts) · [Providers](impls/index.ts)

## Send a message

```ts
import { EmailService } from '@/server/services/email';

const email = new EmailService();
await email.sendMail({
  from: 'noreply@example.com',
  to: 'user@example.com',
  subject: 'Welcome to Evidentia',
  text: 'Thanks for signing up!',
});
```

Pass `html` for an HTML version, an array in `to` for several recipients, and `replyTo` to specify a reply address. The provider types describe attachments and send results.

## Configure and verify

- For SMTP, set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, and `SMTP_SECURE` as required by the server.
- For Resend, set `EMAIL_SERVICE_PROVIDER=resend` and `RESEND_API_KEY`. Use a verified sender.
- Read the current environment keys and defaults in the [email schema](../../../../../packages/env/src/email.ts). Keep credentials in local or deployment configuration.
- Use `await email.verify()` to check the SMTP connection. For end-to-end mail delivery, send a test message to an intended test inbox.

The [unit tests](index.test.ts) cover the service without sending live mail.
