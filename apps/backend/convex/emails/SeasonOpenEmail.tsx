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
  headline: string;
  body: string;
  action: string;
  preview: string;
  picksUrl: string;
  logoUrl: string;
};

/** "24 February", in UTC: these addresses have no timezone on file. */
function dayAndMonth(at: number): string {
  return new Date(at).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

/**
 * What the one email says. Sent while the season's season picks are open
 * (`seasonPicksLockAt` set), it is about them; after they lock, about the
 * first race.
 */
export function seasonOpenEmailCopy(args: {
  season: number;
  raceName?: string;
  seasonPicksLockAt?: number;
}): { subject: string; headline: string; body: string; action: string } {
  if (args.seasonPicksLockAt !== undefined) {
    return {
      subject: `${args.season} season picks are open`,
      headline: `${args.season} season picks are open`,
      body: `Predict the ${args.season} drivers' championship Top 5 and who finishes ahead at every team. Picks lock when pre-season testing starts on ${dayAndMonth(args.seasonPicksLockAt)}.`,
      action: 'Make my season picks',
    };
  }
  const raceName = args.raceName ?? 'first race';
  return {
    subject: `${args.season} picks are open: ${raceName}`,
    headline: `${args.season} picks are open`,
    body: `Pick your Top 5 for the ${raceName}. Each session is scored when it finishes.`,
    action: 'Make my picks',
  };
}

/**
 * The one email a `seasonReminders` address gets: picks are open for the
 * season it asked about. It has no unsubscribe link because there is nothing
 * to unsubscribe from, and the footer says so.
 */
export function SeasonOpenEmail({
  headline = '2027 season picks are open',
  body: bodyText = "Predict the 2027 drivers' championship Top 5 and who finishes ahead at every team. Picks lock when pre-season testing starts on 24 February.",
  action = 'Make my season picks',
  preview = bodyText,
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
      <Preview>{preview}</Preview>
      <Body style={body}>
        <Container style={container}>
          <Section style={logoRow}>
            <Img src={logoUrl} width="32" height="32" alt="" style={logoIcon} />
            <Text style={brandText}>Grand Prix Picks</Text>
          </Section>
          <Hr style={hr} />
          <Section style={section}>
            <Text style={headlineStyle}>{headline}</Text>
            <Text style={text}>{bodyText}</Text>
            <Button className="cta-button" style={button} href={picksUrl}>
              {action}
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
  borderRadius: '16px',
  border: `1px solid ${email.border}`,
  margin: '40px auto',
  padding: '32px',
  maxWidth: '480px',
};

const logoRow = { textAlign: 'center' as const, margin: '0 0 16px' };

const logoIcon = { display: 'inline-block', borderRadius: '6px' };

const brandText = {
  color: email.text,
  fontSize: '22px',
  fontWeight: '600' as const,
  letterSpacing: '0.12em',
  margin: '8px 0 0',
};

const hr = { borderColor: email.border, margin: '20px 0' };

const section = { textAlign: 'center' as const };

const headlineStyle = {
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
  borderRadius: '12px',
  color: email.textOnAccent,
  display: 'inline-block',
  fontSize: '16px',
  fontWeight: '700' as const,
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
