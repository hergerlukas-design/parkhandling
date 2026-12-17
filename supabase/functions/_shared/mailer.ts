// Austauschbare Mail-Schnittstelle für Edge Functions.
// Ein Anbieterwechsel braucht nur eine neue Mailer-Implementierung und eine Zeile in mailerFromEnv().
// Secrets: MAIL_PROVIDER ("resend" Standard oder "smtp"), MAIL_FROM und
//   resend: RESEND_API_KEY
//   smtp:   SMTP_HOST, SMTP_PORT (Standard 465, SSL), SMTP_USER, SMTP_PASSWORD
// Supabase Edge Functions dürfen nicht über Port 25 und 587 senden: SMTP nur mit 465 (SSL/TLS).

export interface MailAttachment {
  filename: string
  /** Inhalt Base64-kodiert */
  contentBase64: string
  contentType?: string
}

export interface MailMessage {
  to: string[]
  subject: string
  text: string
  replyTo?: string
  attachments?: MailAttachment[]
}

export interface Mailer {
  /** Versendet die Mail; wirft bei einem Fehler des Anbieters. */
  send(message: MailMessage): Promise<void>
}

export class ResendMailer implements Mailer {
  constructor(
    private readonly apiKey: string,
    private readonly from: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async send(message: MailMessage): Promise<void> {
    const res = await this.fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: this.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        ...(message.attachments?.length
          ? { attachments: message.attachments.map((a) => ({ filename: a.filename, content: a.contentBase64 })) }
          : {}),
      }),
    })
    if (!res.ok) throw new Error(`Resend ${res.status}: ${(await res.text()).slice(0, 300)}`)
  }
}

export interface SmtpConfig {
  host: string
  port: number
  user: string
  password: string
  from: string
}

/** Versand über das eigene Postfach per SMTP (seit 0.74.0), z. B. IONOS, Strato, All-Inkl. */
export class SmtpMailer implements Mailer {
  constructor(private readonly config: SmtpConfig) {}

  async send(message: MailMessage): Promise<void> {
    // erst beim Senden laden: Funktionen ohne SMTP brauchen nodemailer nicht
    const nodemailer = (await import('npm:nodemailer@6.9.16')).default
    const transport = nodemailer.createTransport({
      host: this.config.host,
      port: this.config.port,
      secure: this.config.port === 465,
      auth: { user: this.config.user, pass: this.config.password },
      connectionTimeout: 15_000,
      greetingTimeout: 15_000,
      socketTimeout: 30_000,
    })
    try {
      await transport.sendMail({
        from: this.config.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        ...(message.replyTo ? { replyTo: message.replyTo } : {}),
        attachments: (message.attachments ?? []).map((a) => ({
          filename: a.filename,
          content: a.contentBase64,
          encoding: 'base64',
          ...(a.contentType ? { contentType: a.contentType } : {}),
        })),
      })
    } catch (e) {
      throw new Error(`SMTP: ${(e as Error).message}`.slice(0, 300))
    } finally {
      transport.close()
    }
  }
}

/** Liefert den konfigurierten Mailer oder null, wenn kein Mail-Dienst eingerichtet ist. */
export function mailerFromEnv(env: { get(key: string): string | undefined }): Mailer | null {
  const provider = env.get('MAIL_PROVIDER') ?? 'resend'
  const from = env.get('MAIL_FROM')
  if (provider === 'resend') {
    const apiKey = env.get('RESEND_API_KEY')
    return apiKey && from ? new ResendMailer(apiKey, from) : null
  }
  if (provider === 'smtp') {
    const host = env.get('SMTP_HOST')
    const user = env.get('SMTP_USER')
    const password = env.get('SMTP_PASSWORD')
    const port = Number(env.get('SMTP_PORT') ?? 465)
    return host && user && password && from ? new SmtpMailer({ host, port, user, password, from }) : null
  }
  return null
}
