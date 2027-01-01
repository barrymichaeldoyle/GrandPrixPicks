import type { ReactNode } from 'react';
import { formatPracticeLap } from '@grandprixpicks/shared/practice';

import { FALLBACK_TEAM_COLOR, TEAM_COLORS } from '../teamColors';
import type { CardDriver } from './kit';
import {
  col,
  e,
  flag,
  gridRow,
  heavy,
  helmet,
  houseCar,
  muted,
  night,
  plate,
  podium,
  row,
  tag,
  teamCar,
  title,
  twoColumns,
  wordmark,
} from './kit';
import type { OgImageSize } from './styles';
import { colors, getOgDimensions } from './styles';

/*
 * The share cards, on the Night grid: a floodlit ground with a kerb along the
 * bottom, one yellow title or figure, and drivers as helmets and code plates.
 * The drawings live in `kit.ts`.
 *
 * Two frames. `linkCard` carries the wordmark and the domain, for a card that
 * travels on its own. `bareCard` has neither, for a card posted as a native
 * image by the account itself: the wordmark would sit under X's ALT badge and
 * repeat the account name above it. (Barry, 2026-10-23.)
 */

function linkCard(size: OgImageSize, ...children: ReactNode[]): ReactNode {
  return night(
    getOgDimensions(size),
    '40px 64px 24px',
    col({ flex: 1, justifyContent: 'center' }, ...children),
    row(
      { alignItems: 'center', justifyContent: 'space-between' },
      wordmark(),
      muted('grandprixpicks.com', 20),
    ),
  );
}

function bareCard(size: OgImageSize, ...children: ReactNode[]): ReactNode {
  return night(
    getOgDimensions(size),
    '32px 56px',
    col({ flex: 1, justifyContent: 'center' }, ...children),
  );
}

/** Title on the left, the drivers and flag that go with it on the right. */
function boardHeader(
  heading: string,
  meta: string,
  aside: ReactNode,
  marginBottom = 20,
): ReactNode {
  return row(
    { alignItems: 'flex-end', justifyContent: 'space-between', marginBottom },
    col({ gap: 8 }, title(heading, 50), heavy(meta, 25)),
    aside,
  );
}

/** The first three home, happiest first. */
function topThree(
  drivers: CardDriver[],
  flagSrc: string | undefined,
): ReactNode {
  return row(
    { alignItems: 'flex-end', gap: 10 },
    ...drivers
      .slice(0, 3)
      .map((driver, index) =>
        helmet(driver, [92, 78, 68][index], index === 0 ? 'happy' : 'ok'),
      ),
    flagSrc
      ? row({ marginLeft: 14, marginBottom: 6 }, flag(flagSrc, 78))
      : null,
  );
}

function positionCell(position: number, size: number): ReactNode {
  return e(
    'div',
    {
      style: {
        display: 'flex',
        width: size * 1.35,
        fontSize: size,
        fontWeight: 900,
        color: position === 1 ? colors.accent : colors.text,
      },
    },
    String(position),
  );
}

/** A figure at the right-hand end of a row. */
function figure(text: string, size: number, first: boolean): ReactNode {
  return e(
    'div',
    {
      style: {
        display: 'flex',
        justifyContent: 'flex-end',
        fontSize: size,
        fontWeight: 900,
        color: first ? colors.accent : colors.text,
      },
    },
    text,
  );
}

export interface StandingsCardEntry {
  position: number;
  code: string;
  name: string;
  color: string;
  points: number;
}

/**
 * Drivers' championship after a race, posted by the app as @GrandPrixPicks.
 * Top ten in two columns, with the gap to the leader under each total.
 */
export function driversStandingsTemplate({
  raceName,
  roundsLeft,
  entries,
}: {
  raceName: string;
  roundsLeft: number;
  entries: StandingsCardEntry[];
}): ReactNode {
  const top = entries.slice(0, 10);
  const leader = top[0]?.points ?? 0;
  return bareCard(
    '16:9',
    boardHeader(
      "Drivers' championship",
      `After the ${raceName}`,
      heavy(
        roundsLeft === 0
          ? 'Final'
          : `${roundsLeft} ${roundsLeft === 1 ? 'round' : 'rounds'} left`,
        25,
      ),
      24,
    ),
    twoColumns(
      top.map((entry) => {
        const first = entry.position === 1;
        return gridRow(
          92,
          first,
          entry.code,
          positionCell(entry.position, 30),
          helmet(entry, 66, first ? 'happy' : 'ok'),
          plate(entry, 27),
          muted(entry.name, 21, { flex: 1 }),
          col(
            { alignItems: 'flex-end' },
            figure(String(entry.points), 32, first),
            first ? null : muted(`-${leader - entry.points}`, 17),
          ),
        );
      }),
      { gap: 7 },
    ),
  );
}

export interface ConsensusCardEntry {
  code: string;
  name: string;
  color: string;
  /** Share of entrants with the driver anywhere in their five, 0-100. */
  pickRate: number;
}

/**
 * What players picked for a session, posted once the picks have locked. The
 * one card nobody else can make. Five rows, each with a bar for the share of
 * entrants who picked the driver.
 */
export function consensusTemplate({
  raceName,
  sessionLabel,
  entrants,
  flagSrc,
  entries,
}: {
  raceName: string;
  sessionLabel: string;
  entrants: number;
  flagSrc?: string;
  entries: ConsensusCardEntry[];
}): ReactNode {
  return bareCard(
    '16:9',
    boardHeader(
      `${sessionLabel} picks`,
      raceName,
      col(
        { alignItems: 'flex-end', gap: 10 },
        flag(flagSrc, 84),
        muted(`${entrants} players · share who picked each driver`, 20),
      ),
      24,
    ),
    col(
      { gap: 7 },
      ...entries.slice(0, 5).map((entry, index) => {
        const first = index === 0;
        return gridRow(
          90,
          first,
          entry.code,
          helmet(entry, 66, first ? 'happy' : 'ok'),
          plate(entry, 27),
          muted(entry.name, 22, { width: 230 }),
          row(
            {
              flex: 1,
              height: 30,
              border: `3px solid ${colors.ink}`,
              borderRadius: 10,
              backgroundColor: colors.ink,
              overflow: 'hidden',
            },
            e('div', {
              style: {
                width: `${Math.max(2, Math.min(100, entry.pickRate))}%`,
                height: 24,
                borderRadius: 7,
                backgroundColor: first ? colors.accent : colors.text,
              },
            }),
          ),
          row(
            { width: 96, justifyContent: 'flex-end' },
            figure(`${Math.round(entry.pickRate)}%`, 32, first),
          ),
        );
      }),
    ),
  );
}

// ────────── Next Race Template (the site-wide brand card) ──────────

export interface NextRaceOgData {
  raceName: string;
  round: number;
  season: number;
  /** Track-local lock date, e.g. "Sat 23 Aug". */
  lockDate: string;
  /** Track-local lock time with zone, e.g. "14:00 CEST". */
  lockTime: string;
  /** Town the circuit is in, e.g. "Monza". Falls back to the season. */
  venue?: string;
  flagSrc?: string;
}

/**
 * The podium beside the headline: the product itself, at a size that survives
 * a 500px preview.
 *
 * The codes are a fixed illustrative Top 5, not a house prediction and not
 * live data: this card is cached by scrapers for weeks, so anything that moves
 * with results would be wrong more often than right. Update the list when the
 * grid changes, the same way any other hard-coded roster fact is updated.
 */
export const BRAND_PODIUM = [
  { code: 'VER', team: 'Red Bull Racing' },
  { code: 'NOR', team: 'McLaren' },
  { code: 'LEC', team: 'Ferrari' },
  { code: 'RUS', team: 'Mercedes' },
  { code: 'PIA', team: 'McLaren' },
].map(({ code, team }) => ({
  code,
  color: TEAM_COLORS[team] ?? FALLBACK_TEAM_COLOR,
}));

/** A label over a value, for the two facts along the bottom of the brand card. */
function bandStat(
  label: string,
  value: string,
  align: 'flex-start' | 'flex-end' = 'flex-start',
): ReactNode {
  return col({ alignItems: align, gap: 2 }, muted(label, 21), heavy(value, 34));
}

/**
 * Shared by the next-race card and the evergreen fallback: wordmark, headline
 * and podium, then the two facts. The headline is the landing page's own, so a
 * visitor meets the same words here and at the top of the page they land on.
 *
 * No drawn button (nothing on an image can be pressed) and no domain (the
 * platform already shows it under the card).
 */
function brandCard(bandLeft: ReactNode, bandRight: ReactNode): ReactNode {
  return night(
    getOgDimensions('og'),
    '40px 56px 26px',
    row(
      { flex: 1, justifyContent: 'space-between' },
      col(
        { justifyContent: 'space-between', paddingBottom: 34 },
        wordmark(24),
        col(
          {},
          ...['Predict', 'the F1', 'Top 5'].map((line) => title(line, 122)),
        ),
      ),
      row(
        { alignItems: 'flex-end', paddingBottom: 30 },
        podium(BRAND_PODIUM, { width: 580, height: 400 }),
      ),
    ),
    row(
      {
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        borderTop: `4px solid ${colors.ink}`,
        paddingTop: 16,
      },
      bandLeft,
      bandRight,
    ),
  );
}

/**
 * Evergreen fallback for off-season / render failures / non-race pages. The
 * same card with facts that cannot go stale.
 */
export function defaultBrandTemplate(): ReactNode {
  return brandCard(
    bandStat('Every race weekend', 'Quali · Sprint · Race'),
    heavy('Free to play', 34, { alignSelf: 'flex-end' }),
  );
}

/**
 * The card that fronts the site itself: what lands in a WhatsApp group, a
 * Discord channel or an X post when somebody drops the bare domain. It is
 * rendered per race because the Grand Prix and its deadline are why a reader
 * taps; `defaultBrandTemplate` / `public/og-default.png` stays as the
 * off-season fallback.
 */
export function nextRaceTemplate(data: NextRaceOgData): ReactNode {
  return brandCard(
    row(
      { alignItems: 'center', gap: 20 },
      flag(data.flagSrc, 78),
      bandStat(
        `Round ${data.round} · ${data.venue ?? data.season}`,
        data.raceName,
      ),
    ),
    bandStat('Picks lock', `${data.lockDate} · ${data.lockTime}`, 'flex-end'),
  );
}

// ────────── Player share cards ──────────

export interface SharePicksOgData {
  raceName: string;
  round: number;
  season: number;
  sessionLabel: string;
  by?: string;
  /** Country flag as a data URI (SVG), rendered next to the race name. */
  flagSrc?: string;
  /** Exactly 5 picks in predicted order, with resolved team colors. */
  picks: { code: string; color: string }[];
}

export type ShareResultsOgData = Omit<SharePicksOgData, 'by'>;

type RaceLine = {
  raceName: string;
  round: number;
  season: number;
  flagSrc?: string;
};

/** The race a card is about: flag, name and round. */
function raceLine({ raceName, round, season, flagSrc }: RaceLine): ReactNode {
  return row(
    { alignItems: 'center', gap: 20 },
    flag(flagSrc, 78),
    col(
      { gap: 2 },
      heavy(raceName, 34),
      muted(`Round ${round} \u00b7 ${season} Season`, 21),
    ),
  );
}

function shareTopFiveTemplate(
  data: SharePicksOgData | ShareResultsOgData,
  heading: string,
  detail: string,
  size: OgImageSize,
): ReactNode {
  return linkCard(
    size,
    row(
      { alignItems: 'center', justifyContent: 'space-between', gap: 30 },
      title(heading, heading.length > 26 ? 50 : 64),
      heavy(detail, 30, { flexShrink: 0 }),
    ),
    row(
      { alignItems: 'center', gap: 16, marginTop: 12 },
      flag(data.flagSrc, 54),
      heavy(data.raceName, 28),
      muted(`Round ${data.round} \u00b7 ${data.season} Season`, 21),
    ),
    row(
      { justifyContent: 'center', marginTop: 16, marginBottom: 20 },
      podium(data.picks, {
        width: 960,
        height: size === '16:9' ? 430 : 346,
        gap: 14,
      }),
    ),
  );
}

export function sharePicksTemplate(
  data: SharePicksOgData,
  size: OgImageSize = 'og',
): ReactNode {
  return shareTopFiveTemplate(
    data,
    `${data.by ? `${data.by}'s` : 'My'} Top 5`,
    data.sessionLabel,
    size,
  );
}

export function shareResultsTemplate(
  data: ShareResultsOgData,
  size: OgImageSize = 'og',
): ReactNode {
  return shareTopFiveTemplate(
    data,
    `${data.sessionLabel} results`,
    'Official Top 5',
    size,
  );
}

export interface ShareH2HPicksOgData {
  raceName: string;
  round: number;
  season: number;
  sessionLabel: string;
  by?: string;
  flagSrc?: string;
  winners: { code: string; color: string }[];
}

export type ShareH2HResultsOgData = Omit<ShareH2HPicksOgData, 'by'>;

/** Tick or cross, drawn as SVG so no font glyph is needed. */
function verdictIcon(correct: boolean): ReactNode {
  return e(
    'svg',
    {
      width: 26,
      height: 26,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: correct ? colors.resultNear : colors.resultMiss,
      'stroke-width': '5',
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    },
    correct
      ? e('path', { d: 'M20 6 9 17l-5-5' })
      : e('path', { d: 'M18 6 6 18M6 6l12 12' }),
  );
}

/**
 * One helmet per team-mate battle, in a single line. A call that missed
 * recedes, so the hits are what a reader counts.
 */
function helmetLine(
  drivers: (CardDriver & { correct?: boolean })[],
  available: number,
): ReactNode {
  const gap = 10;
  const slot = Math.min(
    112,
    (available - gap * (drivers.length - 1)) / drivers.length,
  );
  return row(
    { gap },
    ...drivers.map((driver, index) =>
      e(
        'div',
        {
          key: `${driver.code}-${index}`,
          style: {
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 8,
            width: slot,
            ...(driver.correct === false ? { opacity: 0.55 } : {}),
          },
        },
        helmet(
          driver,
          Math.round(slot * 0.9),
          driver.correct === undefined
            ? 'ok'
            : driver.correct
              ? 'happy'
              : 'sad',
        ),
        plate(driver, Math.round(slot * 0.28), { width: slot }),
        driver.correct === undefined ? null : verdictIcon(driver.correct),
      ),
    ),
  );
}

function shareH2HWinnersTemplate(
  data: ShareH2HResultsOgData,
  heading: string,
  detail: string,
  size: OgImageSize,
): ReactNode {
  const { width } = getOgDimensions(size);
  return linkCard(
    size,
    col(
      { gap: 34 },
      col({ gap: 8 }, title(heading, 72), heavy(detail, 28)),
      helmetLine(data.winners, width - 128),
      raceLine(data),
    ),
  );
}

export function shareH2HPicksTemplate(
  data: ShareH2HPicksOgData,
  size: OgImageSize = 'og',
): ReactNode {
  return shareH2HWinnersTemplate(
    data,
    `${data.by ? `${data.by}'s` : 'My'} team-mate picks`,
    data.sessionLabel,
    size,
  );
}

export function shareH2HResultsTemplate(
  data: ShareH2HResultsOgData,
  size: OgImageSize = 'og',
): ReactNode {
  return shareH2HWinnersTemplate(
    data,
    `${data.sessionLabel} team-mate results`,
    'Team-mate winners',
    size,
  );
}

export interface ShareH2HScoreOgData {
  raceName: string;
  round: number;
  season: number;
  sessionLabel: string;
  by?: string;
  flagSrc?: string;
  correct: number;
  total: number;
  points: number;
  /** Per-matchup verdicts with resolved team colors (older links omit them). */
  picks?: { code: string; color: string; correct: boolean }[];
}

export function shareH2HScoreTemplate(
  data: ShareH2HScoreOgData,
  size: OgImageSize = 'og',
): ReactNode {
  const { width } = getOgDimensions(size);
  const picks = data.picks ?? [];
  const hasPicks = picks.length > 0;
  return linkCard(
    size,
    col(
      { gap: hasPicks ? 22 : 30 },
      heavy(
        `${data.by ? `${data.by}'s` : 'My'} team-mate picks \u00b7 ${data.sessionLabel}`,
        30,
      ),
      row(
        { alignItems: 'flex-end', gap: 22 },
        title(`${data.correct}/${data.total}`, hasPicks ? 118 : 190),
        row(
          { alignItems: 'flex-end', gap: 20, marginBottom: 16 },
          heavy('correct', 42),
          muted(`+${data.points} pts`, 32),
        ),
      ),
      hasPicks ? helmetLine(picks, width - 128) : null,
      raceLine(data),
    ),
  );
}

export interface ShareScoreOgData {
  raceName: string;
  round: number;
  season: number;
  by?: string;
  /** Country flag as a data URI (SVG), rendered next to the race name. */
  flagSrc?: string;
  points: number;
  /** True once every event of the weekend has been scored. */
  final: boolean;
}

/** One big figure on the left and the house car on the right. */
function scoreRow(
  points: number,
  size: number,
  carWidth: number,
  beside?: ReactNode,
): ReactNode {
  return row(
    { alignItems: 'center', justifyContent: 'space-between' },
    row(
      { alignItems: 'flex-end', gap: 18 },
      title(String(points), size),
      col({ marginBottom: size * 0.12 }, beside ?? null, heavy('pts', 46)),
    ),
    houseCar(carWidth),
  );
}

export function shareScoreTemplate(
  data: ShareScoreOgData,
  size: OgImageSize = 'og',
): ReactNode {
  return linkCard(
    size,
    heavy(
      `${data.by ? `${data.by}'s` : 'My'} ${data.final ? 'weekend total' : 'points so far'}`,
      36,
    ),
    scoreRow(data.points, 240, 400),
    row({ marginTop: 18 }, raceLine(data)),
  );
}

// ────────── Practice Results Card (social broadcast) ──────────

export type PracticeCardEntry = {
  position: number;
  code: string;
  color: string;
  bestLapSeconds: number | null;
  gapToLeaderSeconds: number | null;
  lapCount: number | null;
  isReserve: boolean;
};

function practiceRow(entry: PracticeCardEntry): ReactNode {
  const first = entry.position === 1;
  const time =
    first && entry.bestLapSeconds !== null
      ? formatPracticeLap(entry.bestLapSeconds)
      : entry.gapToLeaderSeconds !== null
        ? `+${entry.gapToLeaderSeconds.toFixed(3)}`
        : 'No time';
  return gridRow(
    42,
    first,
    entry.code,
    positionCell(entry.position, 21),
    plate(entry, 17, { width: 62 }),
    entry.isReserve ? muted('Reserve', 17) : null,
    row({ flex: 1, justifyContent: 'flex-end' }, figure(time, 21, first)),
    muted(entry.lapCount === null ? '' : `${entry.lapCount}L`, 17, {
      width: 44,
      justifyContent: 'flex-end',
    }),
  );
}

/**
 * Full-field practice classification card for posting to X as the brand
 * account. Unlike the share/* templates this is broadcast content, not a
 * per-user card, so it shows the entire field rather than a top-N summary.
 */
export function practiceResultsTemplate({
  raceName,
  round,
  season,
  sessionLabel,
  flagSrc,
  entries,
}: {
  raceName: string;
  round: number;
  season: number;
  sessionLabel: string;
  flagSrc?: string;
  entries: PracticeCardEntry[];
}): ReactNode {
  return bareCard(
    '16:9',
    boardHeader(
      `${sessionLabel} results`,
      `${raceName} \u00b7 ${season} Round ${round}`,
      topThree(entries, flagSrc),
      14,
    ),
    twoColumns(entries.map(practiceRow)),
  );
}

// ────────── Qualifying Championship Card ──────────

export type QualifyingChampionshipEntry = {
  position: number;
  code: string;
  color: string;
  points: number;
  /** Places better (positive) or worse (negative) than the real championship. */
  delta: number;
};

/** The movement column: an arrow drawn, not typed, and the places moved. */
function deltaCell(delta: number): ReactNode {
  const color = delta > 0 ? colors.deltaUp : colors.deltaDown;
  return row(
    { alignItems: 'center', justifyContent: 'flex-end', gap: 6, width: 66 },
    delta === 0
      ? muted('–', 22)
      : e(
          'svg',
          { width: 15, height: 15, viewBox: '0 0 24 24' },
          e('path', {
            d: delta > 0 ? 'M12 3 2 21h20z' : 'M12 21 2 3h20z',
            fill: color,
          }),
        ),
    delta === 0 ? null : heavy(String(Math.abs(delta)), 24, { color }),
  );
}

/**
 * The OG card for `/f1-qualifying-standings`: the top ten of the season scored
 * on qualifying alone, each with their movement against the real championship.
 */
export function qualifyingChampionshipTemplate({
  season,
  roundsScored,
  entries,
}: {
  season: number;
  roundsScored: number;
  entries: QualifyingChampionshipEntry[];
}): ReactNode {
  return linkCard(
    'og',
    row(
      {
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        marginBottom: 18,
      },
      title('Qualifying Championship', 50),
      heavy(
        `${season} · after ${roundsScored} ${roundsScored === 1 ? 'round' : 'rounds'}`,
        23,
      ),
    ),
    twoColumns(
      entries.slice(0, 10).map((entry) => {
        const first = entry.position === 1;
        return gridRow(
          62,
          first,
          entry.code,
          positionCell(entry.position, 25),
          helmet(entry, 48, first ? 'happy' : 'ok'),
          row({ flex: 1 }, plate(entry, 22)),
          deltaCell(entry.delta),
          row(
            { width: 76, justifyContent: 'flex-end' },
            figure(String(entry.points), 27, first),
          ),
        );
      }),
      { gap: 5 },
    ),
    muted('Change shown against the World Championship', 19, {
      marginTop: 12,
      marginBottom: 14,
    }),
  );
}

// ────────── Team-mate H2H Results Card (social broadcast) ──────────

export type H2HCardRow = {
  team: string;
  color: string;
  winnerCode: string;
  loserCode: string;
};

/** One team-mate battle: the winner, "beat", and the driver they beat. */
function h2hMatchup({
  team,
  color,
  winnerCode,
  loserCode,
}: H2HCardRow): ReactNode {
  const winner = { code: winnerCode, color };
  const loser = { code: loserCode, color };
  return gridRow(
    76,
    false,
    team,
    helmet(winner, 58, 'happy'),
    plate(winner, 24),
    col(
      { flex: 1, alignItems: 'center' },
      heavy('beat', 21),
      muted(team, 16, { lineHeight: 1.1 }),
    ),
    plate(loser, 24, { dim: true }),
    helmet(loser, 58, 'sad'),
  );
}

/**
 * Team-mate head-to-head results card for posting as the brand account. Shows
 * every matchup for one session, winner first.
 */
export function h2hResultsTemplate({
  raceName,
  round,
  season,
  sessionLabel,
  flagSrc,
  rows,
}: {
  raceName: string;
  round: number;
  season: number;
  sessionLabel: string;
  flagSrc?: string;
  rows: H2HCardRow[];
}): ReactNode {
  return bareCard(
    '16:9',
    boardHeader(
      'Head to head',
      `${raceName.replace(/\s+Grand Prix$/i, ' GP')} \u00b7 ${sessionLabel} results`,
      col(
        { alignItems: 'flex-end', gap: 10 },
        flag(flagSrc, 78),
        muted(`${season} \u00b7 Round ${round}`, 20),
      ),
    ),
    twoColumns(rows.map(h2hMatchup), { gap: 7 }),
  );
}

// ────────── Session Classification Card (social broadcast) ──────────

export type SessionResultEntry = {
  position: number;
  code: string;
  name: string;
  color: string;
  /** DNF / DSQ / DNS / NC label, or null for ranked finishers. */
  status: string | null;
  /**
   * Pole's lap or the winner's time, then each gap to it (`formatGap`).
   * Empty when OpenF1 sent no timing for the driver.
   */
  time: string;
  /**
   * "Q2" or "Q1" when `time` is a gap within that part; empty on other
   * qualifying rows, which keeps the slot so the times line up; null outside
   * qualifying.
   */
  timePart: string | null;
};

function sessionResultRow(entry: SessionResultEntry): ReactNode {
  const first = entry.position === 1;
  return gridRow(
    42,
    first,
    entry.code,
    positionCell(entry.position, 21),
    plate(entry, 17, { width: 62 }),
    muted(entry.name, 19, { flex: 1 }),
    entry.status
      ? // Amber, not red: in this system red means points lost.
        heavy(entry.status, 18, { color: colors.warning })
      : entry.time
        ? row(
            { alignItems: 'center' },
            figure(entry.time, 20, first),
            entry.timePart === null
              ? null
              : muted(entry.timePart, 15, {
                  width: 32,
                  justifyContent: 'flex-end',
                }),
          )
        : null,
  );
}

/**
 * Full classification for a scored session (qualifying, sprint, or race) as a
 * card for posting as the brand account.
 */
export function sessionResultsTemplate({
  raceName,
  sessionLabel,
  flagSrc,
  entries,
}: {
  raceName: string;
  sessionLabel: string;
  flagSrc?: string;
  entries: SessionResultEntry[];
}): ReactNode {
  return bareCard(
    '16:9',
    boardHeader(sessionLabel, raceName, topThree(entries, flagSrc), 14),
    twoColumns(entries.map(sessionResultRow)),
  );
}

// ────────── 2027 line-up ──────────

export type LineUp2027OpenSeat = {
  driver: string;
  team: string;
  color: string;
};

/**
 * The link-preview card for `/f1-2027-driver-line-up`.
 *
 * Leads with the count rather than a grid of 22 names, because the count is
 * the thing that changes and the thing somebody shares the page for. Undecided
 * seats get an empty car each; once every seat is signed, every team does.
 *
 * Every value comes from `src/lib/lineUp2027.ts` by way of the route handler,
 * so the card cannot drift from the page it fronts.
 */
export function lineUp2027Template({
  reviewedLabel,
  signed,
  expected,
  outOfContract,
  total,
  openSeats,
}: {
  reviewedLabel: string;
  signed: number;
  expected: number;
  outOfContract: number;
  total: number;
  openSeats: LineUp2027OpenSeat[];
}): ReactNode {
  const counts = [
    { label: 'Signed', value: signed, color: colors.accent },
    { label: 'Expected', value: expected, color: colors.text },
    { label: 'Out of contract', value: outOfContract, color: colors.warning },
  ].filter(({ value }) => value > 0);
  const decided = signed === total;
  return linkCard(
    'og',
    row(
      { alignItems: 'flex-start', justifyContent: 'space-between' },
      col(
        { gap: 10 },
        heavy('2027 driver line-up', 30),
        title(`${signed} of ${total} seats signed`, 72),
      ),
      muted(`Reviewed ${reviewedLabel}`, 19, { marginTop: 6 }),
    ),
    decided
      ? row(
          { justifyContent: 'space-between', marginTop: 56 },
          ...Object.values(TEAM_COLORS).map((color) => teamCar(color, 90)),
        )
      : row(
          { gap: 60, marginTop: 30 },
          ...counts.map(({ label, value, color }) =>
            row(
              { alignItems: 'center', gap: 14 },
              heavy(String(value), 58, { color }),
              heavy(label, 24),
            ),
          ),
        ),
    openSeats.length > 0
      ? col(
          { gap: 12, marginTop: 30, marginBottom: 16 },
          muted('Still to be decided', 21),
          row(
            { gap: 16 },
            ...openSeats.slice(0, 2).map((seat) =>
              e(
                'div',
                {
                  key: seat.driver,
                  style: { display: 'flex', flex: 1, flexBasis: 0 },
                },
                row(
                  { alignItems: 'center', gap: 22 },
                  teamCar(seat.color, 170),
                  col({ gap: 2 }, heavy(seat.driver, 32), muted(seat.team, 21)),
                ),
              ),
            ),
          ),
        )
      : null,
  );
}

/**
 * The link-preview card for any `/guides/<slug>` article: its title and its
 * summary, both from `guideMeta.ts` by way of the route handler, so a card
 * cannot describe a guide differently from the page it fronts.
 */
export function guideTemplate({
  title: heading,
  summary,
}: {
  title: string;
  summary: string;
}): ReactNode {
  return linkCard(
    'og',
    heavy('F1 guide', 28),
    title(heading, heading.length > 40 ? 68 : 84, { marginTop: 14 }),
    heavy(summary, 28, { marginTop: 28, fontWeight: 500, lineHeight: 1.4 }),
  );
}

// ────────── Race write-up and news cards ──────────

/**
 * The write-up and news cards front editorial pages, so they lead with the
 * race or the story rather than the game. No wordmark: the card unfurls under
 * a post from the account, so the name is already on screen twice (Barry,
 * 2026-10-23).
 */
function editorialCard({
  raceName,
  raceMeta,
  flagSrc,
  byline,
  body,
  footer,
}: {
  raceName: string;
  raceMeta: string;
  flagSrc?: string;
  /** Top right, e.g. the story's source and date. */
  byline?: string;
  body: ReactNode;
  footer?: ReactNode;
}): ReactNode {
  return night(
    getOgDimensions('og'),
    '40px 64px 32px',
    row(
      { alignItems: 'center', justifyContent: 'space-between' },
      row(
        { alignItems: 'center', gap: 18 },
        flag(flagSrc, 66),
        heavy(raceName, 28),
        muted(raceMeta, 23),
      ),
      byline ? muted(byline, 22) : null,
    ),
    col({ flex: 1, justifyContent: 'center' }, body),
    footer ?? null,
  );
}

export interface RaceWriteupOgData {
  raceName: string;
  round: number;
  season: number;
  /** Town the circuit is in, e.g. "Monza". */
  venue?: string;
  hasSprint: boolean;
  flagSrc?: string;
  /** Track-local session starts in weekend order, e.g. "Sun 20:00". */
  sessions: readonly { label: string; day: string; time: string }[];
  /** The zone the session times are in, e.g. "GMT+8". */
  timeZone?: string;
}

/**
 * The card for a race write-up: the Grand Prix named large and the weekend's
 * session times beneath it. The schedule is the one fact every reader of a
 * preview wants, and it never goes stale for a given slug.
 */
export function raceWriteupTemplate(data: RaceWriteupOgData): ReactNode {
  return editorialCard({
    raceName: data.raceName,
    // "Singapore" beside "Singapore Grand Prix" says it twice.
    raceMeta:
      data.venue && !data.raceName.includes(data.venue) ? data.venue : '',
    flagSrc: data.flagSrc,
    byline: data.timeZone ? `Local time · ${data.timeZone}` : undefined,
    body: col(
      {},
      tag(data.hasSprint ? 'Sprint weekend' : 'Race weekend', 22),
      title(data.raceName, data.raceName.length > 20 ? 88 : 100, {
        marginTop: 22,
      }),
      heavy(`${data.season} predictions`, 52, { marginTop: 14 }),
    ),
    // Right-aligned: X draws its ALT badge over the bottom-left of a link
    // card, which used to cover the first session's time.
    footer: row(
      { justifyContent: 'flex-end', gap: 40 },
      ...data.sessions.map((session) =>
        e(
          'div',
          {
            key: session.label,
            style: {
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'flex-end',
            },
          },
          muted(session.label, 20),
          heavy(`${session.day} ${session.time}`, 30),
        ),
      ),
    ),
  });
}

export interface RaceNewsOgData {
  raceName: string;
  flagSrc?: string;
  headline: string;
  sourceName: string;
  /** e.g. "10 Oct 2026". */
  dateLabel: string;
}

/**
 * Headline size by length, so a short story fills the card and a long one
 * still fits at 1200px wide.
 */
function newsHeadlineSize(headline: string): number {
  const length = headline.length;
  if (length <= 48) {
    return 100;
  }
  if (length <= 72) {
    return 84;
  }
  if (length <= 100) {
    return 70;
  }
  if (length <= 135) {
    return 60;
  }
  return 48;
}

/**
 * The card for one news story, served when a write-up link carries
 * `?story=<key>`. X caches a preview by URL, so each story's link unfurls as
 * its own headline while the canonical page stays the write-up.
 *
 * The headline is the story's own, verbatim, and it is the whole card: race
 * and flag top-left, source and date top-right, nothing below, because that
 * is exactly where X draws its ALT badge.
 */
export function raceNewsTemplate(data: RaceNewsOgData): ReactNode {
  return editorialCard({
    raceName: data.raceName,
    raceMeta: '',
    flagSrc: data.flagSrc,
    byline: `${data.sourceName} · ${data.dateLabel}`,
    body: col(
      {},
      tag('News', 22),
      title(data.headline, newsHeadlineSize(data.headline), { marginTop: 24 }),
    ),
  });
}

// ────────── Season Recap Card (per-player share) ──────────

export interface SeasonRecapOgData {
  by: string;
  season: number;
  seasonComplete: boolean;
  /** Season board figures (Top 5 plus H2H), as `/leaderboard` ranks them. */
  points: number;
  rank: number | null;
  players: number;
  weekendsScored: number;
  /** Top 5 detail. */
  exactPicks: number;
  winnerCalls: number;
  bestWeekend: {
    raceName: string;
    points: number;
    rank: number | null;
    players: number;
  } | null;
}

/** One figure of the recap's bottom row: the value over its label. */
function recapStat(label: string, value: string): ReactNode {
  return col({ gap: 2 }, heavy(value, 44), muted(label, 21));
}

/**
 * A player's season as one card: the points large, the rank beside them, and
 * figures underneath that a weekend score card cannot show.
 */
export function seasonRecapTemplate(
  data: SeasonRecapOgData,
  size: OgImageSize = 'og',
): ReactNode {
  return linkCard(
    size,
    heavy(
      `${data.by}'s ${data.season} season${data.seasonComplete ? '' : ' so far'}`,
      36,
    ),
    scoreRow(
      data.points,
      190,
      300,
      data.rank === null
        ? undefined
        : heavy(`P${data.rank} of ${data.players}`, 40, {
            color: colors.textMuted,
          }),
    ),
    row(
      { gap: 54, marginTop: 14, marginBottom: 14 },
      recapStat(
        data.weekendsScored === 1 ? 'weekend' : 'weekends',
        String(data.weekendsScored),
      ),
      recapStat('exact picks', String(data.exactPicks)),
      recapStat(
        data.winnerCalls === 1 ? 'winner called' : 'winners called',
        String(data.winnerCalls),
      ),
      data.bestWeekend
        ? recapStat(
            `best weekend · ${data.bestWeekend.raceName}`,
            data.bestWeekend.rank !== null
              ? `P${data.bestWeekend.rank} of ${data.bestWeekend.players}`
              : `${data.bestWeekend.points} pts`,
          )
        : null,
    ),
  );
}
