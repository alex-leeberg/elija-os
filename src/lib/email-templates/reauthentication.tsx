import * as React from 'react'
import { BilingualAuthEmail } from './BilingualAuthEmail'

interface ReauthenticationEmailProps { token: string }

export const ReauthenticationEmail = ({ token }: ReauthenticationEmailProps) => (
  <BilingualAuthEmail
    preview="Dein Bestätigungscode"
    code={token}
    de={{
      heading: 'Dein Bestätigungscode',
      body: ['Mit diesem Code bestätigst du, dass du es bist:'],
      footer: 'Der Code ist nur kurz gültig. Du hast ihn nicht angefordert? Dann ignoriere diese E-Mail.',
    }}
    en={{
      heading: 'Your verification code',
      body: [`Use this code to confirm your identity: ${token}`],
      footer: "This code expires shortly. If you didn't request it, ignore this email.",
    }}
  />
)

export default ReauthenticationEmail
