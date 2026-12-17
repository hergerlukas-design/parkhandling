// Gestaltete Mails (seit 0.75.0): Briefkopf mit Logo, Text aus der Vorlage, Signatur aus den Einstellungen.
// Reine Funktionen, damit sie ohne Mailserver testbar sind. Das Logo hängt per CID an der Mail.

export const LOGO_CID = 'parkhandling-logo'

const BRAND = 'ParkHandling Park & Fly MUC'
const RED = '#c8102e'

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** Eine Zeile der Signatur: Links, Mail-Adressen und Domains anklickbar, Tabs als Abstand */
function lineHtml(line: string): string {
  const parts = line.split(/(https?:\/\/\S+|[\w.+-]+@[\w-]+\.[\w.-]+|www\.[\w-]+\.[\w.-]+)/g)
  return parts
    .map((p, i) => {
      if (i % 2 === 0) return escapeHtml(p).replace(/\t+/g, '&nbsp;&nbsp;')
      const href = p.includes('@') ? `mailto:${p}` : p.startsWith('http') ? p : `https://${p}`
      const label = p.startsWith('https://maps.') ? 'Anfahrt (Google Maps)' : p
      return `<a href="${escapeHtml(href)}" style="color:${RED};text-decoration:none">${escapeHtml(label)}</a>`
    })
    .join('')
}

/** Absätze (Leerzeile) als <p>, Zeilenumbrüche als <br> */
function paragraphsHtml(text: string, style: string): string {
  return text
    .trim()
    .split(/\n\s*\n/)
    .map((para) => `<p style="${style}">${para.split('\n').map(lineHtml).join('<br>')}</p>`)
    .join('\n')
}

export interface LayoutInput {
  /** Text aus der Vorlage (bereits mit Kennzeichen/Name gefüllt) */
  body: string
  /** Signatur aus settings.mail_signature (Klartext, Zeilen) */
  signature?: string | null
}

/** Textfassung: Vorlage + Signatur nach dem Signatur-Trenner */
export function layoutText({ body, signature }: LayoutInput): string {
  const sig = signature?.trim()
  return sig ? `${body.trim()}\n\n-- \n${BRAND}\n\n${sig}\n` : `${body.trim()}\n`
}

/** HTML-Fassung mit Briefkopf (Logo per CID) und Signatur */
export function layoutHtml({ body, signature }: LayoutInput): string {
  const font = "font-family:Arial,Helvetica,sans-serif;color:#222;"
  const sig = signature?.trim()
  return `<!DOCTYPE html>
<html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head>
<body style="margin:0;padding:0;background:#f2f2f2">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f2f2f2"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background:#ffffff;border-radius:8px;overflow:hidden">
<tr><td style="padding:20px 24px;border-bottom:4px solid ${RED}">
  <table role="presentation" cellpadding="0" cellspacing="0"><tr>
    <td style="vertical-align:middle"><img src="cid:${LOGO_CID}" width="60" height="51" alt="ParkHandling" style="display:block;border:0"></td>
    <td style="vertical-align:middle;padding-left:14px;${font}font-size:18px;font-weight:bold">${escapeHtml(BRAND)}</td>
  </tr></table>
</td></tr>
<tr><td style="padding:24px">
${paragraphsHtml(body, `${font}font-size:15px;line-height:1.5;margin:0 0 14px`)}
</td></tr>
${sig ? `<tr><td style="padding:0 24px 24px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td style="border-top:1px solid #ddd;padding-top:16px">
    <table role="presentation" cellpadding="0" cellspacing="0"><tr>
      <td style="vertical-align:top;padding-right:12px"><img src="cid:${LOGO_CID}" width="40" height="34" alt="" style="display:block;border:0"></td>
      <td style="vertical-align:top;${font}font-size:13px;font-weight:bold;padding-top:8px">${escapeHtml(BRAND)}</td>
    </tr></table>
    ${paragraphsHtml(sig, `${font}font-size:12px;line-height:1.5;color:#555;margin:10px 0 0`)}
  </td></tr></table>
</td></tr>` : ''}
</table>
</td></tr></table>
</body></html>`
}
