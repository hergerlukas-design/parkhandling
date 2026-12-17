import { assert, assertEquals, assertStringIncludes } from 'jsr:@std/assert@1'
import { LOGO_CID, layoutHtml, layoutText } from './mail-layout.ts'

const signature = 'Im Namen der\nCarHandling GmbH\nhttps://maps.app.goo.gl/abc\n\nTel.:\t+49 8123 9893901\nMail:\tfly@parkhandling.com\nWeb:\twww.parkhandling.de'

Deno.test('Textfassung hängt die Signatur nach dem Trenner an', () => {
  assertEquals(layoutText({ body: 'Hallo\n' }), 'Hallo\n')
  const t = layoutText({ body: 'Hallo', signature })
  assertStringIncludes(t, 'Hallo\n\n-- \nIm Namen der')
})

Deno.test('HTML: Logo nur im Briefkopf, Text escaped, Links in der Signatur', () => {
  const h = layoutHtml({ body: 'Guten Tag <Max>,\n\nanbei & mehr', signature })
  assertEquals(h.match(new RegExp(`cid:${LOGO_CID}`, 'g'))?.length, 1)
  assertEquals(h.match(/ParkHandling Park &amp; Fly MUC/g)?.length, 1)
  assertStringIncludes(h, 'Guten Tag &lt;Max&gt;,')
  assertStringIncludes(h, 'anbei &amp; mehr')
  assertStringIncludes(h, 'href="mailto:fly@parkhandling.com"')
  assertStringIncludes(h, 'href="https://www.parkhandling.de"')
  assertStringIncludes(h, '>Anfahrt (Google Maps)</a>')
  assert(!h.includes('<Max>'))
})

Deno.test('HTML ohne Signatur hat keinen Signaturblock', () => {
  const h = layoutHtml({ body: 'Hallo', signature: '  ' })
  assertEquals(h.match(/cid:/g)?.length, 1)
})
