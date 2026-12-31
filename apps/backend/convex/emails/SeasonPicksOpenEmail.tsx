import { emailColors as email } from '@grandprixpicks/shared/tokens';
import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from 'react-email';

import { SANS } from './fonts';

export type SeasonPicksOpenEmailProps = {
  season: number;
  picksUrl: string;
  headline: string;
  intro: string;
  /** What season picks do beyond their own board: they become default picks. */
  detail: string;
  settingsUrl: string;
  unsubscribeUrl?: string;
  logoUrl: string;
};

/**
 * "Season picks are open" (`seasonPicksOpen.ts`), the email the season recap
 * promises. One card, one button to the dashboard, where the picks are made.
 */
export function SeasonPicksOpenEmail({
  season,
  picksUrl,
  headline,
  intro,
  detail,
  settingsUrl,
  unsubscribeUrl,
  logoUrl,
}: SeasonPicksOpenEmailProps) {
  return (
    <Html>
      <Head>
        <style>{`
          .cta-button:hover {
            background-color: ${email.accentHover} !important;
          }
        `}</style>
      </Head>
      <Preview>{intro}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={logoRow}>
            <table
              cellPadding="0"
              cellSpacing="0"
              role="presentation"
              style={{ margin: '0 auto' }}
            >
              <tr>
                <td align="center">
                  <Img
                    src={logoUrl}
                    width="32"
                    height="32"
                    alt=""
                    style={logoIcon}
                  />
                </td>
              </tr>
              <tr>
                <td style={brandText}>Grand Prix Picks</td>
              </tr>
            </table>
          </Section>
          <Hr style={hr} />

          <Section style={section}>
            <Text style={headlineStyle}>{headline}</Text>
            <Text style={text}>{intro}</Text>
            <Text style={text}>{detail}</Text>
            <Button className="cta-button" style={button} href={picksUrl}>
              Make my {season} season picks
            </Button>
          </Section>
          <Hr style={hr} />
          <Text style={footer}>
            You&apos;re receiving this because you have season update emails
            enabled.{' '}
            <Link href={settingsUrl} style={footerLink}>
              Manage notification preferences
            </Link>
            {unsubscribeUrl ? (
              <>
                {' · '}
                <Link href={unsubscribeUrl} style={footerLink}>
                  Unsubscribe
                </Link>
              </>
            ) : null}
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

// The React Email dev server (`pnpm --filter @grandprixpicks/backend email:dev`)
// renders the default export, so it supplies its own sample props.
export default function SeasonPicksOpenPreview() {
  return (
    <SeasonPicksOpenEmail
      season={2027}
      picksUrl="https://grandprixpicks.com/"
      headline="2027 season picks are open"
      intro="Predict the 2027 drivers' championship Top 5 and who finishes ahead at every team. Picks lock when pre-season testing starts: Wed, 24 Feb, 02:00 SAST."
      detail="Your season picks also become your default picks, used for any weekend session you don't pick yourself."
      settingsUrl="https://grandprixpicks.com/settings"
      unsubscribeUrl="https://grandprixpicks.com/settings"
      logoUrl="https://grandprixpicks.com/logo-email.png"
    />
  );
}

const body = {
  backgroundColor: email.page,
  fontFamily: SANS,
  margin: '0',
  padding: '0 8px',
};

const container = {
  backgroundColor: email.surface,
  borderRadius: '16px',
  border: `1px solid ${email.border}`,
  margin: '40px auto',
  padding: '32px',
  maxWidth: '480px',
};

const logoRow = {
  textAlign: 'center' as const,
  margin: '0 0 16px',
};

const logoIcon = {
  display: 'inline-block',
  verticalAlign: 'middle',
  borderRadius: '6px',
};

const brandText = {
  color: email.text,
  fontSize: '22px',
  fontWeight: '600' as const,
  fontFamily: SANS,
  textAlign: 'center' as const,
  paddingTop: '8px',
};

const hr = {
  borderColor: email.border,
  margin: '0',
};

const section = {
  padding: '24px 0 8px',
  textAlign: 'center' as const,
};

const headlineStyle = {
  color: email.text,
  fontSize: '24px',
  fontWeight: '600' as const,
  lineHeight: '1.25',
  margin: '0 0 12px',
};

const text = {
  color: email.textMuted,
  fontSize: '15px',
  lineHeight: '1.5',
  margin: '0 0 24px',
};

const button = {
  backgroundColor: email.accent,
  borderRadius: '12px',
  color: email.textOnAccent,
  display: 'inline-block',
  fontSize: '15px',
  fontWeight: '700' as const,
  padding: '12px 20px',
  textAlign: 'center' as const,
  textDecoration: 'none',
};

const footer = {
  color: email.textMuted,
  fontSize: '12px',
  lineHeight: '1.5',
  margin: '20px 0 0',
  textAlign: 'center' as const,
};

const footerLink = {
  color: email.textMuted,
  textDecoration: 'underline',
};
