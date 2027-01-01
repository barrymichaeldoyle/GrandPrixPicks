import { emailColors as email } from '@grandprixpicks/shared/tokens';
import {
  Body,
  Button,
  Column,
  Container,
  Head,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Row,
  Section,
  Text,
} from 'react-email';

import { SANS } from './fonts';

export type SessionScheduleItem = {
  label: string;
  date: string;
  time: string;
  isSprint: boolean;
};

export type PredictionReminderProps = {
  raceName: string;
  timeUntilLock: string;
  /** The session that locks then, e.g. "Qualifying". */
  lockSession?: string;
  raceUrl: string;
  settingsUrl: string;
  unsubscribeUrl?: string;
  logoUrl: string;
  sessions: Array<SessionScheduleItem>;
  round: number;
  countryCode: string | null;
  /**
   * For a reader who skipped the last round: the weekend's top story goes
   * above the deadline, linked to its card on the race page when there is one.
   */
  lead?: {
    headline: string;
    sourceName: string | null;
    writeupUrl: string | null;
  };
  /** "Last time out: …", the line that says they are already in this game. */
  lastPlayed?: string;
  /**
   * For a reader with default picks: says the lock will use them if they do
   * not pick. Absent for everyone else.
   */
  defaultPicksLine?: string;
};

export function PredictionReminderEmail({
  raceName = 'Australian Grand Prix',
  timeUntilLock = '24 hours',
  lockSession,
  raceUrl = 'https://grandprixpicks.com/races/australia-2026',
  settingsUrl = 'https://grandprixpicks.com/settings',
  unsubscribeUrl,
  logoUrl = 'https://grandprixpicks.com/logo-email.png',
  sessions = [
    {
      label: 'Sprint Quali',
      date: 'Fri, 14 Mar',
      time: '03:30 UTC',
      isSprint: true,
    },
    { label: 'Sprint', date: 'Sat, 15 Mar', time: '03:00 UTC', isSprint: true },
    {
      label: 'Qualifying',
      date: 'Sat, 15 Mar',
      time: '06:00 UTC',
      isSprint: false,
    },
    { label: 'Race', date: 'Sun, 16 Mar', time: '04:00 UTC', isSprint: false },
  ],
  round = 1,
  countryCode = 'au',
  lead,
  lastPlayed,
  defaultPicksLine,
}: PredictionReminderProps) {
  const picksLabel = lockSession ? `${lockSession} picks` : 'Picks';
  return (
    <Html>
      <Head>
        <style>{`
          .cta-button:hover {
            background-color: ${email.accentHover} !important;
          }
        `}</style>
      </Head>
      <Preview>
        {lead
          ? lead.headline
          : `${picksLabel} for the ${raceName} lock in ${timeUntilLock}.`}
      </Preview>
      <Body style={body}>
        <Container style={container}>
          {/* Brand header */}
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
            {lead ? (
              <Section style={leadSection}>
                <Text style={leadHeadline}>{lead.headline}</Text>
                {lead.sourceName ? (
                  <Text style={leadSource}>{lead.sourceName}</Text>
                ) : null}
                {lead.writeupUrl ? (
                  <Link href={lead.writeupUrl} style={leadLink}>
                    Read the story
                  </Link>
                ) : null}
              </Section>
            ) : null}
            {lastPlayed ? <Text style={text}>{lastPlayed}</Text> : null}
            <Text style={text}>
              {picksLabel} for the{' '}
              <strong style={{ color: email.text, whiteSpace: 'nowrap' }}>
                {raceName}
              </strong>{' '}
              lock in{' '}
              <strong style={{ color: email.text, whiteSpace: 'nowrap' }}>
                {timeUntilLock}
              </strong>
              .
            </Text>
            {defaultPicksLine ? (
              <Text style={text}>{defaultPicksLine}</Text>
            ) : null}

            {/* Race info card (like RaceCard) */}
            <Section style={raceCard}>
              {/* Flag + Round row */}
              <Row style={raceHeaderRow}>
                <Column style={raceHeaderLeft}>
                  {countryCode && (
                    <Img
                      src={`https://flagcdn.com/w160/${countryCode.toLowerCase()}.png`}
                      width="40"
                      height="30"
                      alt=""
                      style={countryFlag}
                    />
                  )}
                  <span style={roundLabel}>Round {round}</span>
                </Column>
              </Row>

              {/* Race name */}
              <Text style={raceNameStyle}>{raceName}</Text>

              {/* Session schedule */}
              {sessions.length > 0 && (
                <Section style={scheduleSection}>
                  {sessions.map((s) => (
                    <Row key={s.label} style={scheduleRow}>
                      <Column style={scheduleLabelCol}>
                        {s.isSprint ? (
                          <span style={sprintBadge}>{s.label}</span>
                        ) : (
                          <span style={sessionLabel}>{s.label}</span>
                        )}
                      </Column>
                      <Column style={scheduleTimeCol}>
                        <span style={scheduleDate}>{s.date}</span>
                        <span style={scheduleTime}> · {s.time}</span>
                      </Column>
                    </Row>
                  ))}
                </Section>
              )}
            </Section>

            <Button className="cta-button" style={button} href={raceUrl}>
              Make my picks
            </Button>
          </Section>
          <Hr style={hr} />
          <Text style={footer}>
            You&apos;re receiving this because you have prediction reminders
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

/* ── Styles ─────────────────────────────────────────── */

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
  letterSpacing: '0.12em',
};

const hr = {
  borderColor: email.border,
  margin: '20px 0',
};

const section = {
  textAlign: 'center' as const,
};

const text = {
  color: email.textMuted,
  fontSize: '16px',
  lineHeight: '24px',
  margin: '0 0 24px',
};

/* Lapsed lead: the weekend's story above the deadline */
const leadSection = {
  margin: '0 0 24px',
  padding: '0 0 20px',
  borderBottom: `1px solid ${email.border}`,
};
const leadHeadline = {
  color: email.text,
  fontSize: '18px',
  fontWeight: 600,
  lineHeight: '26px',
  margin: '0 0 6px',
};
const leadSource = {
  color: email.textMuted,
  fontSize: '13px',
  lineHeight: '18px',
  margin: '0 0 10px',
};
const leadLink = {
  color: email.text,
  fontSize: '15px',
  textDecoration: 'underline',
};

/* Race card */
const raceCard = {
  backgroundColor: email.surfaceMuted,
  borderRadius: '12px',
  padding: '16px',
  margin: '0 0 24px',
  textAlign: 'left' as const,
  border: `1px solid ${email.border}`,
};

const raceHeaderRow = {
  margin: '0 0 8px',
};

const raceHeaderLeft = {
  verticalAlign: 'middle' as const,
};

const countryFlag = {
  display: 'inline-block',
  verticalAlign: 'middle',
  borderRadius: '4px',
  marginRight: '10px',
};

const roundLabel = {
  color: email.textMuted,
  fontSize: '13px',
  fontFamily: SANS,
  fontWeight: '500' as const,
  verticalAlign: 'middle',
};

const raceNameStyle = {
  color: email.text,
  fontSize: '18px',
  fontWeight: '600' as const,
  margin: '4px 0 12px',
  lineHeight: '24px',
};

const scheduleSection = {
  margin: '0',
};

const scheduleRow = {
  margin: 0,
};

const scheduleLabelCol = {
  width: '120px',
  padding: '4px 0',
  textAlign: 'left' as const,
  verticalAlign: 'middle' as const,
};

const scheduleTimeCol = {
  padding: '4px 0',
  textAlign: 'right' as const,
  verticalAlign: 'middle' as const,
};

const sessionLabel = {
  color: email.text,
  fontSize: '14px',
  fontWeight: '500' as const,
  lineHeight: '22px',
  display: 'inline-block' as const,
};

const sprintBadge = {
  color: email.sprint,
  fontSize: '14px',
  fontWeight: '600' as const,
  lineHeight: '22px',
  display: 'inline-block' as const,
};

const scheduleDate = {
  color: email.textMuted,
  fontSize: '13px',
  fontFamily: SANS,
  lineHeight: '1.2',
};

const scheduleTime = {
  color: email.textMuted,
  fontSize: '13px',
  fontFamily: SANS,
  lineHeight: '1.2',
  whiteSpace: 'nowrap' as const,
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
};

const footer = {
  color: email.textMuted,
  fontSize: '12px',
  lineHeight: '18px',
  textAlign: 'center' as const,
  margin: '0',
};

const footerLink = {
  color: email.text,
  textDecoration: 'underline',
};

// The React Email dev server (`pnpm --filter @grandprixpicks/backend email:dev`)
// renders the default export, so it supplies its own sample props.
export default function PredictionReminderPreview() {
  return (
    <PredictionReminderEmail
      raceName="Azerbaijan Grand Prix"
      timeUntilLock="24 hours"
      lockSession="Qualifying"
      raceUrl="https://grandprixpicks.com/races/azerbaijan-2026"
      settingsUrl="https://grandprixpicks.com/settings"
      unsubscribeUrl="https://grandprixpicks.com/settings"
      logoUrl="https://grandprixpicks.com/logo-email.png"
      round={17}
      countryCode="az"
      sessions={[
        {
          label: 'Qualifying',
          date: 'Sat, 26 Sep',
          time: '12:00 UTC',
          isSprint: false,
        },
        {
          label: 'Race',
          date: 'Sun, 27 Sep',
          time: '11:00 UTC',
          isSprint: false,
        },
      ]}
    />
  );
}
