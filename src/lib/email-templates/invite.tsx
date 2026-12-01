import * as React from 'react'
import { BilingualAuthEmail } from './BilingualAuthEmail'

interface InviteEmailProps { siteName: string; siteUrl: string; confirmationUrl: string }

export const InviteEmail = ({ siteName, confirmationUrl }: InviteEmailProps) => (
  <BilingualAuthEmail
    preview={`Du wurdest zu ${siteName} eingeladen`}
    url={confirmationUrl}
    de={{
      heading: 'Du wurdest eingeladen',
      body: [`Du wurdest eingeladen, ${siteName} beizutreten. Mit dem Knopf unten nimmst du die Einladung an und legst dein Konto an.`],
      button: 'Einladung annehmen',
      footer: 'Du hast keine Einladung erwartet? Dann kannst du diese E-Mail einfach ignorieren.',
    }}
    en={{
      heading: "You've been invited",
      body: [`You've been invited to join ${siteName}. Accept the invitation to create your account.`],
      button: 'Accept invitation',
      footer: "If you weren't expecting this invitation, you can safely ignore this email.",
    }}
  />
)

export default InviteEmail
