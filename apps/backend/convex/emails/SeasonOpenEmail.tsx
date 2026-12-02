import { emailColors as email } from '@grandprixpicks/shared/tokens';
import {
  Body,
  Button,
  Container,
  Head,
  Hr,
  Html,
  Img,
  Preview,
  Section,
  Text,
} from 'react-email';

import { SANS } from './fonts';

export type SeasonOpenEmailProps = {
  season: number;
  raceName: string;
  picksUrl: string;
  logoUrl: string;
};

/**
 * The one email a `seasonReminders` address gets: picks are open for the
 * season it asked about. It has no unsubscribe link because there is nothing
 * to unsubscribe from, and the footer says so.
 */
export function SeasonOpenEmail({
  season = 2027,
  raceName = 'Bahrain Grand Prix',
  picksUrl = 'https://grandprixpicks.com/',
  logoUrl = 'https://grandprixpicks.com/logo-email.png',
}: SeasonOpenEmailProps) {
  return (
    <Html>
      <Head>
        <style>{`
          .cta-button:hover {
            background-color: ${email.accentHover} !important;
          }
        `}</style>
      </Head>
      <Preview>{`Pick your Top 5 for the ${raceName}.`}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={logoRow}>
            <Img src={logoUrl} width="32" height="32" alt="" style={logoIcon} />
            <Text style={brandText}>Grand Prix Picks</Text>
          </Section>
          <Hr style={hr} />
          <Section style={section}>
            <Text style={headline}>{season} picks are open</Text>
            <Text style={text}>
              Pick your Top 5 for the{' '}
              <strong style={{ color: email.text }}>{raceName}</strong>. Each
              session is scored when it finishes.
            </Text>
            <Button className="cta-button" style={button} href={picksUrl}>
              Make my picks
            </Button>
          </Section>
          <Hr style={hr} />
          <Text style={footer}>
            You asked for this email on grandprixpicks.com. It is the only one
            this address will get.
          </Text>
        </Container>
      </Body>
    </Html>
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
  borderRadius: '4px',
  border: `1px solid ${email.border}`,
  margin: '40px auto',
  padding: '32px',
  maxWidth: '480px',
};

const logoRow = { textAlign: 'center' as const, margin: '0 0 16px' };

const logoIcon = { display: 'inline-block', borderRadius: '4px' };

const brandText = {
  color: email.text,
  fontSize: '22px',
  fontWeight: '600' as const,
  letterSpacing: '0.12em',
  margin: '8px 0 0',
};

const hr = { borderColor: email.border, margin: '20px 0' };

const section = { textAlign: 'center' as const };

const headline = {
  color: email.text,
  fontSize: '20px',
  fontWeight: '600' as const,
  lineHeight: '28px',
  margin: '0 0 16px',
};

const text = {
  color: email.textMuted,
  fontSize: '16px',
  lineHeight: '24px',
  margin: '0 0 12px',
};

const button = {
  backgroundColor: email.accent,
  borderRadius: '2px',
  color: email.textOnAccent,
  display: 'inline-block',
  fontSize: '16px',
  fontWeight: '600' as const,
  padding: '12px 24px',
  textDecoration: 'none',
  marginTop: '12px',
};

const footer = {
  color: email.textMuted,
  fontSize: '12px',
  lineHeight: '18px',
  textAlign: 'center' as const,
  margin: '0',
};
