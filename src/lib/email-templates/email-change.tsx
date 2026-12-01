import * as React from 'react'
import { BilingualAuthEmail } from './BilingualAuthEmail'

interface EmailChangeEmailProps {
  siteName: string
  // oldEmail is the user's current address (HookData.OldEmail). For the
  // NEW-recipient half of a secure email_change fanout, `email` equals the
  // recipient (NEW), so the "from" line must render oldEmail.
  oldEmail: string
  email: string
  newEmail: string
  confirmationUrl: string
}

export const EmailChangeEmail = ({ siteName, oldEmail, newEmail, confirmationUrl }: EmailChangeEmailProps) => (
  <BilingualAuthEmail
    preview={`Neue E-Mail-Adresse für ${siteName} bestätigen`}
    url={confirmationUrl}
    de={{
      heading: 'Neue E-Mail-Adresse bestätigen',
      body: [`Du möchtest deine E-Mail-Adresse für ${siteName} von ${oldEmail} auf ${newEmail} ändern. Bitte bestätige das mit dem Knopf unten.`],
      button: 'Änderung bestätigen',
      footer: 'Das warst du nicht? Bitte sichere dein Konto sofort.',
    }}
    en={{
      heading: 'Confirm your email change',
      body: [`You asked to change your ${siteName} email from ${oldEmail} to ${newEmail}.`],
      button: 'Confirm change',
      footer: "If you didn't request this change, please secure your account immediately.",
    }}
  />
)

export default EmailChangeEmail
