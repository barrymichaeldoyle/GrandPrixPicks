import { createFileRoute, Link } from '@tanstack/react-router';
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from '@grandprixpicks/shared/contact';
import { ArrowLeft } from 'lucide-react';

import { Button } from '@/components/Button/Button';

import { PageHeader } from '@/components/PageHeader';
import { setStaticContentCacheHeaders } from '@/lib/publicPageCacheHeaders';
import { pageMeta } from '@/lib/site';
import { useInAppView } from '@/hooks/useInAppView';

export const Route = createFileRoute('/terms')({
  loader: setStaticContentCacheHeaders,
  component: TermsPage,
  head: () =>
    pageMeta({
      title: 'Terms of Service | Grand Prix Picks',
      description:
        'Terms of service for Grand Prix Picks: the rules and conditions for using the F1 prediction game and running your account.',
      path: '/terms',
    }),
});

function TermsPage() {
  const inApp = useInAppView();
  return (
    <div className="min-h-screen bg-page">
      <div className="mx-auto max-w-3xl px-4 py-6">
        <PageHeader
          title="Terms of service"
          subtitle="Last updated: December 2026"
        />

        <div className="reveal-up reveal-delay-1 prose prose-invert max-w-none space-y-8 leading-7 text-text-muted">
          <section>
            <h2 className="mb-2 text-xl font-semibold text-text">
              1. Acceptance of terms
            </h2>
            <p>
              These Terms of Service govern your use of Grand Prix Picks and are
              provided by Barry Michael Doyle Software Solutions (Pty) Ltd
              (&quot;we&quot;, &quot;us&quot;, or &quot;the app&quot;). By using
              Grand Prix Picks, you agree to these terms. If you do not agree,
              please do not use the app.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-xl font-semibold text-text">
              2. Description of service
            </h2>
            <p>
              Grand Prix Picks is a fan-made prediction game where users predict
              the top 5 finishers for each session of a Formula 1 race weekend
              (qualifying, sprint qualifying, sprint, and race) and earn points
              based on accuracy. Users can also make head-to-head (H2H)
              predictions on team-mate matchups. The app is provided for
              entertainment only and is not endorsed by Formula 1, the FIA, or
              any related entities. Some pages contain affiliate links to the
              official F1 Store, and we earn a commission on purchases made
              through them.
            </p>
          </section>

          <section id="age">
            <h2 className="mb-2 text-xl font-semibold text-text">
              3. Eligibility and account
            </h2>
            <p>
              You must be 13 or older to create an account, or older if the law
              in your country sets a higher age. If you are under 18, you need
              the permission of a parent or guardian. You are responsible for
              keeping your account credentials secure and for all activity under
              your account. One account per person; do not create multiple
              accounts to gain an unfair advantage. Your username, display name,
              predictions, and scores are publicly visible on your profile page
              and the leaderboard.
            </p>
            <p className="mt-3">
              Anyone too young for an account, or who would rather not have one,
              can play as a family player in someone else&apos;s account. The
              account holder chooses a nickname, makes or enters the picks, and
              is responsible for that player. A family player has no login, no
              profile page, and does not appear on public leaderboards or in the
              feed. Their nickname, picks and scores are visible only to members
              of private leagues the account holder adds them to.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-xl font-semibold text-text">
              4. Acceptable use
            </h2>
            <p>
              You agree to use the app in good faith and not to cheat, abuse
              bugs, manipulate scores, or harass other users. Please choose a
              username that is respectful; we discourage offensive, hateful,
              discriminatory, or otherwise inappropriate usernames. We may
              remove predictions, adjust scores, change or remove usernames, or
              suspend or terminate accounts if we reasonably believe you have
              violated these terms or abused the service.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-xl font-semibold text-text">
              5. Predictions and scoring
            </h2>
            <p>
              Predictions must be submitted before the deadline for each session
              (qualifying, sprint qualifying, sprint, and race each lock
              independently at their scheduled start time). Once a session is
              locked, predictions for that session cannot be changed. Scoring
              rules are defined within the app and may be updated; we will use
              reasonable efforts to communicate material changes.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-xl font-semibold text-text">
              6. Disclaimer
            </h2>
            <p>
              The app is provided &quot;as is&quot; without warranties of any
              kind. We do not guarantee uninterrupted access, accuracy of data,
              or compatibility with your device. We are not liable for any
              indirect, incidental, or consequential damages arising from your
              use of the app.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-xl font-semibold text-text">
              7. Changes to the terms or service
            </h2>
            <p>
              We may change these terms or the app at any time. The &quot;Last
              updated&quot; date will be revised when we change the terms.
              Continued use after changes constitutes acceptance. We may
              discontinue the service with reasonable notice where feasible.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-xl font-semibold text-text">8. Contact</h2>
            <p>
              For questions about these terms or the app, contact us at{' '}
              <a href={SUPPORT_MAILTO} className="text-accent underline">
                {SUPPORT_EMAIL}
              </a>{' '}
              or via the{' '}
              <Link to="/support" className="text-accent underline">
                Support page
              </Link>
              .
            </p>
          </section>
        </div>

        {inApp ? null : (
          <Button asChild size="sm" leftIcon={ArrowLeft} className="mt-8">
            <Link to="/">Back to home</Link>
          </Button>
        )}
      </div>
    </div>
  );
}
