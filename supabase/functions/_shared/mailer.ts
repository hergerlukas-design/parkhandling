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
  /** Inline-Bild (z. B. Logo im Briefkopf), im HTML als cid:<cid> (seit 0.75.0) */
  cid?: string
}

export interface MailMessage {
  to: string[]
  /** Sichtbare Kopie (seit 0.74.1, z. B. settings.mail_cc) */
  cc?: string[]
  subject: string
  text: string
  /** Gestaltete Fassung (seit 0.75.0); text bleibt die Klartext-Alternative */
  html?: string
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
        ...(message.cc?.length ? { cc: message.cc } : {}),
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
        ...(message.replyTo ? { reply_to: message.replyTo } : {}),
        ...(message.attachments?.length
          ? { attachments: message.attachments.map((a) => ({ filename: a.filename, content: a.contentBase64, ...(a.cid ? { content_id: a.cid } : {}) })) }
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
        ...(message.cc?.length ? { cc: message.cc } : {}),
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
        ...(message.replyTo ? { replyTo: message.replyTo } : {}),
        attachments: (message.attachments ?? []).map((a) => ({
          filename: a.filename,
          content: a.contentBase64,
          encoding: 'base64',
          ...(a.contentType ? { contentType: a.contentType } : {}),
          ...(a.cid ? { cid: a.cid } : {}),
        })),
      })
    } catch (e) {
      throw new Error(`SMTP: ${(e as Error).message}`.slice(0, 300))
    } finally {
      transport.close()
    }
  }
}

type Env = { get(key: string): string | undefined }

const val = (env: Env, key: string) => env.get(key)?.trim() || undefined

function provider(env: Env): string {
  return (val(env, 'MAIL_PROVIDER') ?? 'resend').toLowerCase()
}

/** Welche Secrets für den gewählten Anbieter fehlen (nur Namen, nie Werte) – für die Fehlermeldung */
export function missingMailConfig(env: Env): string[] {
  const p = provider(env)
  const need = p === 'smtp' ? ['MAIL_FROM', 'SMTP_HOST', 'SMTP_USER', 'SMTP_PASSWORD']
    : p === 'resend' ? ['MAIL_FROM', 'RESEND_API_KEY']
      : ['MAIL_PROVIDER (smtp oder resend)']
  return need.filter((k) => k.includes(' ') || !val(env, k))
}

/** Liefert den konfigurierten Mailer oder null, wenn kein Mail-Dienst eingerichtet ist. */
export function mailerFromEnv(env: Env): Mailer | null {
  const from = val(env, 'MAIL_FROM')
  if (provider(env) === 'resend') {
    const apiKey = val(env, 'RESEND_API_KEY')
    return apiKey && from ? new ResendMailer(apiKey, from) : null
  }
  if (provider(env) === 'smtp') {
    const host = val(env, 'SMTP_HOST')
    const user = val(env, 'SMTP_USER')
    const password = env.get('SMTP_PASSWORD') // Passwort nicht kürzen
    const port = Number(val(env, 'SMTP_PORT') ?? 465)
    return host && user && password && from ? new SmtpMailer({ host, port, user, password, from }) : null
  }
  return null
}

/** Adressen aus einer Einstellung (Text mit Komma/Leerraum oder Liste) – nur gültig aussehende */
export function addressList(value: unknown): string[] {
  const raw = Array.isArray(value) ? value.join(',') : typeof value === 'string' ? value : ''
  return raw.split(/[\s,;]+/).map((a) => a.trim()).filter((a) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(a))
}
