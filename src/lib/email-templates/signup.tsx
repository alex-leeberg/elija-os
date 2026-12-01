import * as React from 'react'
import { BilingualAuthEmail } from './BilingualAuthEmail'

interface SignupEmailProps { siteName: string; siteUrl: string; recipient: string; confirmationUrl: string }

export const SignupEmail = ({ siteName, recipient, confirmationUrl }: SignupEmailProps) => (
  <BilingualAuthEmail
    preview={`Bitte bestätige deine E-Mail für ${siteName}`}
    url={confirmationUrl}
    de={{
      heading: 'E-Mail bestätigen',
      body: [`Schön, dass du dich bei ${siteName} angemeldet hast!`, `Bitte bestätige deine E-Mail-Adresse (${recipient}) mit dem Knopf unten.`],
      button: 'E-Mail bestätigen',
      footer: 'Du hast dich nicht angemeldet? Dann kannst du diese E-Mail einfach ignorieren.',
    }}
    en={{
      heading: 'Confirm your email',
      body: [`Thanks for signing up for ${siteName}! Please confirm your email address (${recipient}).`],
      button: 'Verify email',
      footer: "If you didn't create an account, you can safely ignore this email.",
    }}
  />
)

export default SignupEmail
