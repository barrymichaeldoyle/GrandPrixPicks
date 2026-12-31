import { createFileRoute, Link } from '@tanstack/react-router';

import { setStaticContentCacheHeaders } from '@/lib/publicPageCacheHeaders';

import { Button } from '@/components/Button/Button';
import { QuestionList } from '@/components/reading/QuestionList';
import { READING_HEADING } from '@/components/reading/readingClasses';
import { ReadingHeader } from '@/components/reading/ReadingHeader';
import { ReadingSurface } from '@/components/reading/ReadingSurface';
import { breadcrumbSchema, pageMeta, siteConfig } from '@/lib/site';

const faqs = [
  {
    question: 'Do grid penalties change my qualifying score?',
    answer:
      'No. We use the qualifying classification, not the starting grid. A driver who qualifies P2 and receives a five-place grid penalty still counts as P2.',
  },
  {
    question: 'Do post-race penalties change my race score?',
    answer:
      'Yes, if the penalty changes the official race classification. We update the result and rescore the whole session.',
  },
  {
    question: 'What if a driver is disqualified from qualifying?',
    answer:
      'That does change the qualifying classification, so it changes the result we score. The same applies when deleted lap times alter the published order.',
  },
  {
    question: 'What happens to my Head-to-Head pick if a driver retires?',
    answer:
      'It still counts. Retired and disqualified drivers remain ordered in the official classification, and we use that order to settle the matchup.',
  },
  {
    question: 'What if neither driver in a Head-to-Head matchup starts?',
    answer:
      'The matchup is void and is removed from the available H2H points for that session. Your pick is neither right nor wrong.',
  },
  {
    question: 'How long after a session can my score change?',
    answer:
      'We check at roughly three hours, twelve hours and three days after publication. We can still apply a later FIA amendment manually.',
  },
  {
    question: 'Will I be told if my score changes?',
    answer:
      'Yes. An official amendment that changes your points triggers an in-app notification. The amended session also carries a note explaining the classification change.',
  },
] as const;

/** Bumped whenever the policy itself changes, not on copy tweaks. */
const POLICY_LAST_UPDATED = '2026-07-27';

const POLICY_LAST_UPDATED_LABEL = new Date(
  POLICY_LAST_UPDATED,
).toLocaleDateString('en-GB', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebPage',
      '@id': `${siteConfig.url}/results-policy#page`,
      url: `${siteConfig.url}/results-policy`,
      name: 'How F1 penalties affect results',
      description:
        'How Grand Prix Picks scores F1 sessions when penalties, disqualifications and retirements change the official classification.',
      inLanguage: 'en',
      dateModified: POLICY_LAST_UPDATED,
      isPartOf: { '@id': `${siteConfig.url}/#app` },
      about: {
        '@type': 'Thing',
        name: 'Formula 1 penalties and race classification',
      },
    },
    breadcrumbSchema('/results-policy', [
      { name: 'Results policy', path: '/results-policy' },
    ]),
    {
      // Google retired FAQ rich results in May 2026. Kept because it stays
      // valid Schema.org and is still read by Bing and the AI crawlers; do not
      // expect SERP real estate from it.
      '@type': 'FAQPage',
      '@id': `${siteConfig.url}/results-policy#faq`,
      mainEntity: faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.question,
        acceptedAnswer: {
          '@type': 'Answer',
          text: faq.answer,
        },
      })),
    },
  ],
};

export const Route = createFileRoute('/results-policy')({
  loader: setStaticContentCacheHeaders,
  component: ResultsPolicyPage,
  head: () => {
    const meta = pageMeta({
      // The page's search impressions are questions about why the standings
      // moved hours after the race (position 6.7, 2 clicks from 149 in
      // October 2026), so the title and the first sentence answer that.
      title: 'Why F1 Results Change After the Race | Grand Prix Picks',
      description:
        'Results can change hours after the flag: post-race penalties and disqualifications rewrite the official classification. Grid penalties only move the start.',
      path: '/results-policy',
    });
    return {
      ...meta,
      scripts: [
        {
          type: 'application/ld+json',
          children: JSON.stringify(structuredData),
        },
      ],
    };
  },
});

const sessionRules = [
  {
    session: 'Qualifying & Sprint Qualifying',
    rule: 'Use the classification, not the grid',
    detail:
      'A grid penalty changes where a driver starts the race. It does not rewrite the qualifying result, so it does not change your qualifying score.',
    noteLabel: 'What changes it',
    exception:
      'A qualifying disqualification or deleted lap time can change the qualifying classification. We use the revised order.',
  },
  {
    session: 'Race & Sprint',
    rule: 'Use the final official classification',
    detail:
      'If a time penalty, disqualification or other stewards’ decision changes the official finishing order, we update our result and rescore the session.',
    noteLabel: 'What does not change it',
    exception:
      'Fines and licence penalty points do not change the classification, so they do not change your score.',
  },
] as const;

const COPY = 'gpp-reading-copy mt-3 space-y-3';

const RETIREMENTS = [
  {
    term: 'DNF, DSQ or NC',
    detail:
      'The driver is still ordered in the official classification. We use that order for Top 5 and Head-to-Head scoring. NC means not classified, usually too few laps completed to be ranked.',
  },
  {
    term: 'One DNS',
    detail: 'In a team-mate matchup, the driver who started wins.',
  },
  {
    term: 'Both DNS',
    detail:
      'The matchup is void and removed from the available H2H points for that session.',
  },
] as const;

const timeline = [
  {
    title: 'We publish the first result',
    detail:
      'We score the classification available after the session. At this point, points may still change.',
  },
  {
    title: 'We check it again',
    detail:
      'Automatic checks run about 3 hours, 12 hours and 3 days after publication. A later FIA amendment can still be applied manually.',
  },
  {
    title: 'We rescore and notify',
    detail:
      'If the official order changed, we recalculate the session for everyone. If your points changed, you receive an in-app notification with your new session total.',
  },
] as const;

function ResultsPolicyPage() {
  return (
    <div className="min-h-screen">
      <ReadingHeader
        title="How results and penalties are scored"
        actions={
          <>
            <Button asChild size="md">
              <Link to="/races">Make your picks</Link>
            </Button>
            <Button asChild size="md" variant="secondary">
              <Link to="/how-to-play">How scoring works</Link>
            </Button>
          </>
        }
      >
        <p>
          Your picks are scored against the official classification for each
          session. If that classification changes, we update the scores.
        </p>
        <p className="mt-3 text-sm text-text-soft">
          Last updated{' '}
          <time dateTime={POLICY_LAST_UPDATED}>
            {POLICY_LAST_UPDATED_LABEL}
          </time>
        </p>
      </ReadingHeader>

      <ReadingSurface className="max-w-3xl space-y-14">
        <section aria-labelledby="principle-heading">
          <h2 id="principle-heading" className={READING_HEADING}>
            The published classification is the result
          </h2>
          <div className={COPY}>
            <p>
              We do not score the starting grid or the order at the chequered
              flag. We score the official classification published for that
              session.
            </p>
            <p className="font-bold text-rd-head">
              When the official classification changes, our scores change with
              it.
            </p>
          </div>
        </section>

        <section aria-labelledby="sessions-heading">
          <h2 id="sessions-heading" className={READING_HEADING}>
            Which result we use
          </h2>
          <div className={COPY}>
            <p>
              The key distinction is whether a penalty changes the
              classification for the session being scored.
            </p>
          </div>

          <div className="mt-8 grid gap-x-10 gap-y-8 sm:grid-cols-2">
            {sessionRules.map((row) => (
              <div key={row.session}>
                <h3 className="text-xl leading-tight font-black">
                  {row.session}
                </h3>
                <p className="mt-1 font-bold text-rd-soft">{row.rule}</p>
                <div className={COPY}>
                  <p>{row.detail}</p>
                  <p>
                    <strong className="text-rd-head">{row.noteLabel}: </strong>
                    {row.exception}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <h3 className="mt-10 text-xl leading-tight font-black">
            One penalty, two different results
          </h3>
          <div className={COPY}>
            <p>
              A driver qualifies P2 and picks up a five-place grid penalty for a
              gearbox change. The next day, they finish P4 but receive a
              ten-second penalty and are classified P6.
            </p>
          </div>
          <ul className="mt-5 grid gap-5 sm:grid-cols-2">
            <li className="gpp-reading-copy">
              <span className="block text-3xl leading-none font-black text-rd-head">
                P2
              </span>
              <span className="mt-1.5 block font-bold text-rd-head">
                Qualifying
              </span>
              The grid drop does not change the qualifying classification.
            </li>
            <li className="gpp-reading-copy">
              <span className="block text-3xl leading-none font-black text-rd-head">
                P6
              </span>
              <span className="mt-1.5 block font-bold text-rd-head">Race</span>
              The time penalty does change the race classification.
            </li>
          </ul>
        </section>

        <section aria-labelledby="retirements-heading">
          <h2 id="retirements-heading" className={READING_HEADING}>
            DNF, DNS and DSQ
          </h2>
          <dl className="mt-5 space-y-4">
            {RETIREMENTS.map((row) => (
              <div
                key={row.term}
                className="sm:grid sm:grid-cols-[9rem_1fr] sm:gap-5"
              >
                <dt className="font-black text-rd-head">{row.term}</dt>
                <dd className="gpp-reading-copy">{row.detail}</dd>
              </div>
            ))}
          </dl>
          <div className={COPY}>
            <p>
              These labels are shown on the result instead of a finishing
              position.
            </p>
          </div>
        </section>

        <section aria-labelledby="timeline-heading">
          <h2 id="timeline-heading" className={READING_HEADING}>
            After a session ends
          </h2>
          <div className={COPY}>
            <p>
              Early points are provisional. This is what happens if the
              classification changes later.
            </p>
          </div>
          <ol className="mt-6 space-y-6">
            {timeline.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span
                  aria-hidden
                  className="night-ball size-10 bg-button-accent text-lg"
                >
                  {index + 1}
                </span>
                <div>
                  <h3 className="text-lg leading-10 font-bold">{step.title}</h3>
                  <p className="gpp-reading-copy">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="fairness-heading">
          <h2 id="fairness-heading" className={READING_HEADING}>
            The same correction applies to everyone
          </h2>
          <div className={COPY}>
            <p>
              We rescore the full session for every player. Points may go up, go
              down or stay the same. Leaderboards and season standings are then
              recalculated.
            </p>
            <p>
              Your original picks stay locked. An amendment never reopens a
              session or lets anyone edit a prediction.
            </p>
          </div>
          <div className="mt-6 grid gap-x-10 gap-y-6 sm:grid-cols-2">
            <div>
              <h3 className="text-lg font-bold">Official amendment</h3>
              <p className="gpp-reading-copy mt-1">
                The real-world classification changed. We add a note to the
                session and notify you if your points changed.
              </p>
            </div>
            <div>
              <h3 className="text-lg font-bold">Data correction</h3>
              <p className="gpp-reading-copy mt-1">
                Our entry did not match the classification already published. We
                fix and rescore it without an amendment notification.
              </p>
            </div>
          </div>
        </section>

        <QuestionList
          id="faq-heading"
          heading="Common questions"
          items={faqs}
        />
      </ReadingSurface>

      <section className="px-4 py-12 text-center">
        <h2 className="gpp-display-h2">Spotted a result that looks wrong?</h2>
        <p className="gpp-reading-copy mx-auto mt-3 max-w-xl text-text">
          If a session does not match the official classification, tell us and
          we will check it against the FIA result and amend it if needed.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Button asChild size="lg">
            <Link to="/support">Contact support</Link>
          </Button>
          <Button asChild size="md" variant="secondary">
            <Link to="/how-to-play">How to play</Link>
          </Button>
        </div>
      </section>
    </div>
  );
}
