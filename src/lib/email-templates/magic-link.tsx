import * as React from 'react'
import { BilingualAuthEmail } from './BilingualAuthEmail'

interface MagicLinkEmailProps { siteName: string; confirmationUrl: string }

export const MagicLinkEmail = ({ siteName, confirmationUrl }: MagicLinkEmailProps) => (
  <BilingualAuthEmail
    preview={`Dein Anmelde-Link für ${siteName}`}
    url={confirmationUrl}
    de={{
      heading: 'Dein Anmelde-Link',
      body: [`Mit dem Knopf unten meldest du dich bei ${siteName} an. Der Link ist nur kurz gültig.`],
      button: 'Anmelden',
      footer: 'Du hast keinen Link angefordert? Dann kannst du diese E-Mail einfach ignorieren.',
    }}
    en={{
      heading: 'Your login link',
      body: [`Use the button below to log in to ${siteName}. This link expires shortly.`],
      button: 'Log in',
      footer: "If you didn't request this link, you can safely ignore this email.",
    }}
  />
)

export default MagicLinkEmail
