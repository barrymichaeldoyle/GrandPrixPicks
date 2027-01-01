import { createFileRoute, Link } from '@tanstack/react-router';

import { setStaticContentCacheHeaders } from '@/lib/publicPageCacheHeaders';

import { READING_PROSE } from '@/components/reading/readingClasses';
import { ReadingHeader } from '@/components/reading/ReadingHeader';
import { ReadingSurface } from '@/components/reading/ReadingSurface';
import {
  breadcrumbSchema,
  organizationSchema,
  pageMeta,
  siteConfig,
} from '@/lib/site';
import { PicksCallToAction } from '@/components/PicksCallToAction/PicksCallToAction';

export const Route = createFileRoute('/about')({
  loader: setStaticContentCacheHeaders,
  component: AboutPage,
  head: () => {
    const meta = pageMeta({
      title: 'About Grand Prix Picks | Who Makes It and How It Works',
      description:
        'An independent, fan-made Formula 1 prediction game with no gambling and no real-money betting. Who builds it, where results come from, and how to get in touch.',
      path: '/about',
    });
    return {
      ...meta,
      scripts: [
        {
          type: 'application/ld+json',
          children: JSON.stringify({
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'AboutPage',
                '@id': `${siteConfig.url}/about#page`,
                url: `${siteConfig.url}/about`,
                name: 'About Grand Prix Picks',
                inLanguage: 'en',
                isPartOf: { '@id': `${siteConfig.url}/#app` },
              },
              organizationSchema(),
              breadcrumbSchema('/about', [{ name: 'About', path: '/about' }]),
            ],
          }),
        },
      ],
    };
  },
});

function AboutPage() {
  return (
    <div className="min-h-screen">
      <ReadingHeader title="About Grand Prix Picks">
        An independent Formula 1 prediction game, built and run by one person.
      </ReadingHeader>
      <ReadingSurface className={`max-w-3xl ${READING_PROSE}`}>
        <section>
          <h2>What this is</h2>
          <p>
            Grand Prix Picks is a free prediction game for Formula 1 race
            weekends. You rank the five drivers you expect to finish at the
            front of each session, choose who will finish ahead in each team,
            and score points based on how close you were. Your points add up
            over the season on the global leaderboard and in any leagues you
            join.
          </p>
          <p>
            There is no gambling. You can’t stake money and there is nothing to
            cash out.
          </p>
        </section>

        <section>
          <h2>Who makes it</h2>
          <p>
            Grand Prix Picks is built and maintained by{' '}
            <a
              href={siteConfig.author.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {siteConfig.author.name}
            </a>
            , a software engineer and Formula 1 fan. It started as a way to
            settle arguments with friends about who would finish where, and grew
            into a full season-long game with leagues and team-mate picks.
          </p>
          <p>
            It is operated by Barry Michael Doyle Software Solutions (Pty) Ltd.
            Grand Prix Picks is an independent fan site, not endorsed by Formula
            1, the FIA or any Formula 1 team. Team&nbsp;and driver names are
            used for identification only. Some pages link to the official F1
            Store as an affiliate, and we earn a commission on purchases made
            through those links.
          </p>
        </section>

        <section>
          <h2>Where the results come from</h2>
          <p>
            Every session is scored on the official FIA classification. If a
            penalty after the race changes it, we rescore the session.
          </p>
          <p>
            We check each result again over the next three days to catch late
            changes. The&nbsp;
            <Link to="/results-policy">
              results&nbsp;and penalties page
            </Link>{' '}
            has the full policy.
          </p>
        </section>

        <section>
          <h2>Getting in touch</h2>
          <p>
            The quickest route is the <Link to="/support">support form</Link>,
            which goes straight to me. If something has been scored wrongly,
            include the race and session and I will look at it.
          </p>
          <p>
            You can also find the game on{' '}
            <a
              href={siteConfig.social.x.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {siteConfig.social.x.handle} on X
            </a>
            ,{' '}
            <a
              href={siteConfig.social.instagram.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {siteConfig.social.instagram.handle} on Instagram
            </a>
            , and at{' '}
            <a
              href={siteConfig.social.reddit.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              {siteConfig.social.reddit.name}
            </a>
            .
          </p>
        </section>
      </ReadingSurface>
      <PicksCallToAction className="px-4 py-12" placement="about" />
    </div>
  );
}
