import * as React from 'react'
import { BilingualAuthEmail } from './BilingualAuthEmail'

interface RecoveryEmailProps { siteName: string; confirmationUrl: string }

export const RecoveryEmail = ({ siteName, confirmationUrl }: RecoveryEmailProps) => (
  <BilingualAuthEmail
    preview={`Passwort zurücksetzen für ${siteName}`}
    url={confirmationUrl}
    de={{
      heading: 'Passwort zurücksetzen',
      body: [`Wir haben eine Anfrage erhalten, dein Passwort für ${siteName} zurückzusetzen. Mit dem Knopf unten wählst du ein neues.`],
      button: 'Neues Passwort wählen',
      footer: 'Du hast das nicht angefordert? Dann ignoriere diese E-Mail – dein Passwort bleibt unverändert.',
    }}
    en={{
      heading: 'Reset your password',
      body: [`We received a request to reset your password for ${siteName}.`],
      button: 'Reset password',
      footer: "If you didn't request this, ignore this email. Your password will not change.",
    }}
  />
)

export default RecoveryEmail
