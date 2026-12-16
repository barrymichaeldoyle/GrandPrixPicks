import { formatWeekendSpan } from '@/lib/weekendSpan';
import type { ComponentProps, ReactNode } from 'react';

import { RACE_WRITEUP_PICKS_ANCHOR } from '@/components/race-writeups/DeferredRaceWriteupPicks';
import { RaceFaqSection } from '@/components/race-writeups/RaceFaqSection';
import { RaceWriteupArticle } from '@/components/race-writeups/RaceWriteupArticle';
import { RaceWriteupChampionshipContext } from '@/components/race-writeups/RaceWriteupChampionshipContext';
import { RaceWriteupFinish } from '@/components/race-writeups/RaceWriteupFinish';
import { RaceWriteupHero } from '@/components/race-writeups/RaceWriteupHero';
import { RaceWriteupNextRound } from '@/components/race-writeups/RaceWriteupNextRound';
import {
  finishedRaceSummary,
  RaceWriteupFinishedResults,
} from '@/components/race-writeups/RaceWriteupFinishedResults';
import { RaceWriteupPage } from '@/components/race-writeups/RaceWriteupPage';
import { WeekendNewsSection } from '@/components/WeekendNewsSection';
import { WeekendPracticeSection } from '@/components/WeekendPracticeSection';
import type { RaceWriteupData } from '@/lib/raceWriteupLoader';
import {
  getRaceWriteupPhase,
  isRaceWriteupLive,
  raceWriteupHeroSummary,
} from '@/lib/raceWriteupPhase';
import { followingRound } from '@/lib/raceWriteups';

/**
 * A race write-up laid out the standard way: hero, the weekend's news, the
 * article, the picker, practice, the championship, FAQs and the next round.
 *
 * Six write-ups were this page copied by hand, differing only in the values
 * passed here and the article sections passed as children. Copies drift: one
 * lost the gate that keeps the pick button off a round whose picks are not
 * open yet, which the others had gained after Austin's opened five days late.
 * A route now supplies its facts and its prose, and the page is built once.
 *
 * The five earlier write-ups (Monza, Madrid, Baku, Sepang, Singapore), which
 * were laid out by hand, are built on it too. They were finished archives by
 * the time they moved, so the options after `children` keep each page as it
 * was rather than restyling it. A new write-up should need none of them.
 */
export function StandardRaceWriteup({
  data,
  raceSlug,
  raceName,
  flagCode,
  venueName,
  signalsHeading,
  timeZone,
  timeZoneLabel,
  summary,
  reviewedAt,
  sources,
  faqs,
  raceReport,
  children,
  hero: heroOverrides,
  finishedSummary,
  raceReportBeforeConsensus = false,
  newsAfterLock = false,
  rail = true,
  picksLast = false,
}: {
  data: RaceWriteupData;
  raceSlug: string;
  /** "Las Vegas Grand Prix": the title and the hero summary's subject. */
  raceName: string;
  flagCode: string;
  /** Where the race is, as players say it: "Las Vegas", "Lusail". */
  venueName: string;
  /**
   * The circuit section's heading, which the hero also links to. Omit it on
   * a page with no circuit section.
   */
  signalsHeading?: string;
  /** The track's IANA zone; the schedule and the eyebrow dates use it. */
  timeZone: string;
  timeZoneLabel: string;
  /** The hero's one sentence about this weekend while it is still to come. */
  summary: string;
  reviewedAt: number;
  sources: ReactNode;
  faqs: readonly { question: string; answer: string }[];
  /**
   * What decided the race: the archive's short, sourced account, shown under
   * the result once the race is finished (`docs/race-writeup-lifecycle.md`,
   * Sunday and Monday). Omit it until it has been written and checked.
   */
  raceReport?: ReactNode;
  /** The article's sections. */
  children: ReactNode;
  /**
   * Hero props to use instead of the ones built here: a typed eyebrow or
   * title, no next-race link, a schedule without weather.
   */
  hero?: Partial<ComponentProps<typeof RaceWriteupHero>>;
  /**
   * The hero's line once the race is finished. Defaults to the podium
   * (`finishedRaceSummary`).
   */
  finishedSummary?: string;
  /** Put `raceReport` between the official result and the player consensus. */
  raceReportBeforeConsensus?: boolean;
  /** Keep the weekend's news at the top after picks lock, not only while live. */
  newsAfterLock?: boolean;
  /** The sticky section list and action beside the article on wide screens. */
  rail?: boolean;
  /**
   * End the page with the picker (once finished, the closing panel), after
   * the FAQs and the next round, instead of putting it straight after the
   * article.
   */
  picksLast?: boolean;
}) {
  const {
    race,
    championship,
    weather,
    weatherNow,
    news,
    season,
    practice,
    nextRace,
  } = data;
  const phase = getRaceWriteupPhase(race, weatherNow);
  const isLive = isRaceWriteupLive(phase);
  const isFinished = phase === 'finished';
  // The picker takes over from the closing panel by itself once this round is
  // the next on the calendar (`RaceWriteupFinish`), so the page needs no edit
  // on the day picks open. Austin's opened five days late for want of one.
  const canPick = isLive && (!nextRace || nextRace.slug === raceSlug);
  const primaryActionTargetId = canPick ? RACE_WRITEUP_PICKS_ANCHOR : undefined;
  const showNews = isLive || newsAfterLock;

  const finish = (
    <RaceWriteupFinish
      isLive={isLive}
      phase={phase}
      raceId={race._id}
      round={race.round}
      season={race.season}
      raceSlug={raceSlug}
      venueName={venueName}
      // Last on the page, a finished weekend links the next round just above
      // it instead, so the finish does not print it a second time.
      nextRace={picksLast && isFinished ? undefined : nextRace}
      hasSprint={race.hasSprint}
      loadImmediately
    />
  );

  return (
    <RaceWriteupPage
      hero={
        <RaceWriteupHero
          flagCode={flagCode}
          eyebrow={`${formatWeekendSpan(race, timeZone)} · ${venueName} · Round ${race.round}`}
          title={`${raceName} 2026 ${isFinished ? 'results' : 'predictions'}`}
          summary={raceWriteupHeroSummary(
            phase,
            `The ${raceName}`,
            summary,
            finishedSummary ?? finishedRaceSummary(data.top5),
          )}
          phase={phase}
          raceSlug={raceSlug}
          primaryActionTargetId={primaryActionTargetId}
          nextRace={isFinished ? nextRace : undefined}
          venueName={venueName}
          signalsHeading={signalsHeading}
          lap={data.lap}
          schedule={{
            race,
            timeZone,
            timeZoneLabel,
            weather,
            now: weatherNow,
          }}
          {...heroOverrides}
        />
      }
      storeLinkInFooter={!(showNews && news.items.length > 0)}
      reviewedAt={reviewedAt}
      sources={sources}
    >
      {/* The weekend's news opens the page: see the Singapore route and
          `docs/race-writeup-lifecycle.md`. Renders nothing until there is an
          item. */}
      {showNews ? (
        <WeekendNewsSection items={news.items} storePage={raceSlug} />
      ) : null}
      {/* A finished page leads with what it is an archive of: the result and
          how players picked, which `race-writeup-lifecycle.md` asks for and
          the noindexed race page cannot rank with. Both render nothing until
          there is a scored or locked session. */}
      {isFinished ? (
        <RaceWriteupFinishedResults
          data={data}
          venueName={venueName}
          afterResult={raceReportBeforeConsensus ? raceReport : undefined}
        />
      ) : null}
      {isFinished && !raceReportBeforeConsensus ? raceReport : null}
      {rail ? (
        <RaceWriteupArticle
          actions={{ phase, raceSlug, venueName, primaryActionTargetId }}
        >
          {children}
        </RaceWriteupArticle>
      ) : (
        children
      )}
      {picksLast ? null : finish}
      {/* Practice follows the article and the call to pick. It renders
          nothing until there is a session. */}
      {isLive ? (
        <WeekendPracticeSection
          results={practice}
          raceSlug={raceSlug}
          schedule={race}
        />
      ) : null}

      {isLive ? (
        <RaceWriteupChampionshipContext
          championship={championship}
          races={season.races}
          thisRound={race.round}
          venueName={venueName}
        />
      ) : null}

      <RaceFaqSection faqs={faqs} />

      {/* While live, `RaceWriteupFinish` holds the picker, so the next round
          is linked here; once finished it prints the next round itself,
          unless it comes last. */}
      {isLive ? (
        <RaceWriteupNextRound
          nextRace={followingRound(season.races, race.round)}
        />
      ) : picksLast && isFinished ? (
        <RaceWriteupNextRound nextRace={nextRace} />
      ) : null}
      {picksLast ? finish : null}
    </RaceWriteupPage>
  );
}
