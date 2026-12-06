import { expect, test } from '@playwright/test';

import { seedLeagueFixtureForAuthenticatedUser } from './helpers/leagues';
import { hasRaceOpenForPicks, OFF_SEASON_SKIP_REASON } from './helpers/season';
import { seedScenarioForAuthenticatedUser } from './helpers/smoke';

test.describe('[auth] smoke', () => {
  test('uses the race-weekend dashboard at the home URL', async ({ page }) => {
    test.setTimeout(60_000);

    await seedScenarioForAuthenticatedUser(page, {
      scenario: 'race_upcoming_signed_in_no_picks',
      namespace: 'scenario__dashboard_signed_in_no_picks__pwauth',
      targetPath: '/',
    });

    // The word "Dashboard" is the document title and has not been body copy
    // since the weekend card became the page. Asserting on the title keeps the
    // "this is the dashboard" half of the check, and the hero keeps the rest.
    await expect(page).toHaveTitle(/^Dashboard \| /);
    // The weekend hero is the calendar's current race. Scenario races are kept
    // off the calendar, so between seasons the dashboard has no weekend to
    // show however the scenario is seeded.
    if (await hasRaceOpenForPicks()) {
      await expect(page.getByTestId('dashboard-weekend-hero')).toBeVisible();
    } else {
      test.info().annotations.push({
        type: 'skipped-check',
        description: `weekend hero. ${OFF_SEASON_SKIP_REASON}`,
      });
    }
    await expect(
      page.getByRole('heading', {
        name: "Everyone's a strategist on Sunday. Prove it.",
      }),
    ).toHaveCount(0);
  });

  test('shows signed-in header controls for the seeded primary actor', async ({
    page,
  }) => {
    test.setTimeout(60_000);

    await seedScenarioForAuthenticatedUser(page, {
      scenario: 'race_upcoming_signed_in_complete',
      namespace: 'scenario__race_upcoming_signed_in_complete__pwauth',
    });

    await expect(page.getByTestId('header-sign-in-button')).toHaveCount(0);
  });

  test('shows seeded owner prediction sections for an authenticated locked H2H scenario', async ({
    page,
  }) => {
    test.setTimeout(60_000);

    await seedScenarioForAuthenticatedUser(page, {
      scenario: 'race_locked_signed_in_complete_h2h_no_results',
      namespace:
        'scenario__race_locked_signed_in_complete_h2h_no_results__pwauth',
      targetPath:
        '/races/scenario-race-locked-signed-in-complete-h2h-no-results-pwauth-race?session=quali',
    });

    const top5Section = page.getByTestId('race-top5-section');
    const h2hSection = page.getByTestId('race-h2h-section');

    await expect(top5Section).toBeVisible();
    await expect(h2hSection).toBeVisible();
    await expect(
      top5Section.getByRole('heading', { name: 'Top 5', exact: true }),
    ).toBeVisible();
    await expect(
      h2hSection.getByRole('heading', {
        name: 'Head-to-Head',
        exact: true,
      }),
    ).toBeVisible();
  });

  test('shows the signed-in weekend recap on a finished scored race', async ({
    page,
  }) => {
    test.setTimeout(60_000);

    await seedScenarioForAuthenticatedUser(page, {
      scenario: 'race_finished_scored_h2h_standard',
      namespace: 'scenario__race_finished_scored_h2h_standard__pwauth',
    });

    // The counterpart to the public assertions in public-smoke. The two
    // surfaces split cleanly on a fully scored weekend:
    //
    // The header keeps reporting public scoring progress, so the block does not
    // vanish once the weekend finishes scoring...
    const resultsSummary = page.getByTestId('race-results-summary');
    await expect(resultsSummary).toBeVisible();
    await expect(resultsSummary).toContainText('All sessions scored');
    // ...and it defers the viewer's own total to the recap rather than printing
    // the same number twice.
    await expect(resultsSummary).not.toContainText('Weekend total');
    await expect(resultsSummary).not.toContainText('pts');

    // The recap owns the personal result.
    const recap = page.getByTestId('weekend-recap');
    await expect(recap).toBeVisible();
    await expect(recap).toContainText('pts');

    // By test id, not copy: the heading is now the neutral "Session results"
    // for every viewer (H2HResultsSection.test.tsx asserts the old wording is
    // gone), and this assertion is about the block being there at all.
    await expect(page.getByTestId('session-points-breakdown')).toBeVisible();
  });

  test('shows my leagues, discover leagues, and an owned league detail page', async ({
    page,
  }) => {
    test.setTimeout(60_000);

    const { fixture } = await seedLeagueFixtureForAuthenticatedUser(page, {
      namespace: 'smoke__league__auth',
    });

    await expect(
      page.locator('h1').filter({ hasText: 'Leagues' }),
    ).toBeVisible();
    await expect(page.getByText(fixture.ownedLeague.name)).toBeVisible();

    await page.getByRole('button', { name: 'Discover' }).click();
    await expect(page.getByText(fixture.publicLeague.name)).toBeVisible();

    await page.goto(fixture.ownedLeague.route);

    await expect(
      page.getByRole('heading', { name: fixture.ownedLeague.name }),
    ).toBeVisible();
    await expect(page.getByText('2 members')).toBeVisible();
    await expect(page.getByText('Share League')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Settings' })).toBeVisible();
  });
});
