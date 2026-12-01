import * as React from 'react'
import { Body, Button, Container, Head, Heading, Hr, Html, Img, Preview, Text } from '@react-email/components'

/**
 * Auth emails are German-first with an English block below: the auth hook
 * carries no reliable language for the recipient, and German must win.
 */
export type AuthCopy = { heading: string; body: string[]; button?: string; footer: string }

export function BilingualAuthEmail({ preview, de, en, url, code }: {
  preview: string
  de: AuthCopy
  en: AuthCopy
  url?: string
  code?: string
}) {
  const block = (c: AuthCopy, lang: string, first: boolean) => (
    <div lang={lang}>
      <Heading style={first ? h1 : h2}>{c.heading}</Heading>
      {c.body.map((p, i) => <Text key={i} style={first ? text : textSmall}>{p}</Text>)}
      {code && first ? <Text style={codeStyle}>{code}</Text> : null}
      {url && c.button ? <Button style={first ? button : buttonSecondary} href={url}>{c.button}</Button> : null}
      <Text style={footer}>{c.footer}</Text>
    </div>
  )
  return (
    <Html lang="de" dir="ltr">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Img src="https://elija.life/elija-logo.png" width="36" height="36" alt="Elija OS" style={{ borderRadius: '8px', marginBottom: '24px' }} />
          {block(de, 'de', true)}
          <Hr style={hr} />
          {block(en, 'en', false)}
        </Container>
      </Body>
    </Html>
  )
}

const main = { backgroundColor: '#ffffff', fontFamily: 'Arial, sans-serif' }
const container = { maxWidth: '560px', padding: '32px 24px' }
const h1 = { fontSize: '22px', fontWeight: 'bold' as const, color: '#0f172a', margin: '0 0 20px' }
const h2 = { fontSize: '17px', fontWeight: 'bold' as const, color: '#334155', margin: '0 0 12px' }
const text = { fontSize: '16px', color: '#475569', lineHeight: '1.5', margin: '0 0 25px' }
const textSmall = { fontSize: '14px', color: '#475569', lineHeight: '1.5', margin: '0 0 16px' }
const codeStyle = { fontFamily: 'Courier, monospace', fontSize: '22px', fontWeight: 'bold' as const, color: '#0f172a', margin: '0 0 30px' }
const button = { backgroundColor: '#0088F2', color: '#ffffff', fontSize: '16px', border: '1px solid #0088F2', borderRadius: '8px', padding: '12px 20px', textDecoration: 'none' }
const buttonSecondary = { ...button, backgroundColor: '#ffffff', color: '#0066B8', fontSize: '14px', padding: '8px 14px' }
const footer = { fontSize: '12px', color: '#475569', margin: '24px 0 0' }
const hr = { borderColor: '#e2e8f0', margin: '32px 0' }
