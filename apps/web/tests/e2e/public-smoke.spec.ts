import { expect, test } from '@playwright/test';

import { expectHashTargetBelowHeader } from './helpers/hashTarget';
import { waitForHydration } from './helpers/hydration';
import { applyScenario } from './helpers/scenarios';
import { hasRaceOpenForPicks, OFF_SEASON_SKIP_REASON } from './helpers/season';

test.describe('[public] smoke', () => {
  test('uses the public landing experience at the home URL', async ({
    page,
  }) => {
    await page.goto('/');

    // The hero's copy changes often, and asserting it word for word kept this
    // spec red for two weeks after a headline rewrite; that there is one is
    // the check.
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const header = page.getByRole('banner');
    await expect(
      header.getByRole('link', { name: 'How it works' }),
    ).toBeVisible();
    await expect(header.getByTestId('header-sign-in-button')).toBeVisible();
    await expect(page.getByText('Dashboard', { exact: true })).toHaveCount(0);

    // Everything above holds all year. The call to action and the picker
    // below need an open race.
    test.skip(!(await hasRaceOpenForPicks()), OFF_SEASON_SKIP_REASON);

    // The landing page owns its own CTA, so the header does not repeat it here
    // — the hero button and then the deadline strip carry the action instead.
    await expect(
      header.getByRole('link', { name: 'Make your picks' }),
    ).toBeHidden();
    await expect(
      page.getByRole('link', { name: 'Make your picks' }).first(),
    ).toBeVisible();
    await expect(header.getByTestId('header-sign-in-button')).toBeVisible();
    await expect(page.getByText('Dashboard', { exact: true })).toHaveCount(0);

    // Driver buttons are server-rendered, so they are clickable well before
    // React attaches the draft handlers. Wait for the real thing rather than a
    // fixed sleep — see waitForHydration.
    await expect(
      page.getByRole('heading', { name: 'Choose your Top 5' }),
    ).toBeVisible();
    const driverButtons = page.locator(
      'button[data-testid^="driver-"]:not([disabled])',
    );
    await waitForHydration(driverButtons.first());
    for (let pick = 0; pick < 5; pick += 1) {
      await driverButtons.first().click();
      if (pick < 4) {
        await expect(page.getByTestId('picks-remaining')).toContainText(
          `${4 - pick} left`,
        );
      }
    }
    // Filling the fifth slot no longer swaps the panel on its own: the player
    // gets their finished order to check and moves on when they choose to.
    await page.getByRole('button', { name: 'Add team-mate picks' }).click();

    await expect(
      page.getByRole('heading', { name: 'Pick each team-mate winner' }),
    ).toBeVisible();
    // Duels the Top 5 already settles start out filled in, so how many are
    // left to ask depends on which five drivers were picked: fewer than the
    // 11 on the grid, never none. The total is read rather than written down,
    // and the check is that the sequence moves on.
    const progress = page.getByTestId('h2h-duel-progress');
    // The team being asked about follows the count ("1 of 8: Red Bull").
    await expect(progress).toHaveText(/^Team-mate pick 1 of \d+\b/);
    const total = Number(
      (await progress.textContent())?.match(/of (\d+)/)?.[1],
    );
    expect(total).toBeGreaterThan(1);
    expect(total).toBeLessThanOrEqual(11);
    await page
      .locator(
        '[data-testid="h2h-duel-picker"] [data-testid="h2h-duel-panel"] button',
      )
      .first()
      .click();
    await expect(progress).toHaveText(
      new RegExp(`^Team-mate pick 2 of ${total}\\b`),
    );

    await page.goto('/how-to-play');
    const guideHeader = page.getByRole('banner');
    await expect(
      guideHeader.getByRole('link', { name: 'How it works' }),
    ).toBeVisible();
    await expect(
      guideHeader.getByRole('link', { name: 'Make your picks' }),
    ).toHaveAttribute('href', '/#make-picks');
    await expect(
      guideHeader.getByTestId('header-sign-in-button'),
    ).toBeVisible();
    await expect(
      guideHeader.getByRole('link', { name: 'Races', exact: true }),
    ).toHaveCount(0);
  });

  test('scrolls an in-app cross-route hash link to its target', async ({
    page,
  }) => {
    // The target is the landing page's picker, which only exists while a race
    // is open.
    test.skip(!(await hasRaceOpenForPicks()), OFF_SEASON_SKIP_REASON);
    await page.goto('/how-to-play');

    const pickerLink = page.getByRole('link', { name: 'Try the F1 picker' });
    await waitForHydration(pickerLink);
    await pickerLink.click();

    await expect(page).toHaveURL(/\/#make-picks$/);
    await expectHashTargetBelowHeader(page, 'make-picks');
  });

  test('opens a write-up hash below the sticky header', async ({ page }) => {
    await page.goto('/f1-2026-italian-grand-prix-predictions#track-map');

    const heading = page.getByRole('heading', {
      name: 'Where overtakes happen',
    });
    await waitForHydration(heading);
    await expectHashTargetBelowHeader(page, 'track-map');
    await expect
      .poll(() =>
        heading.evaluate((element) => document.activeElement === element),
      )
      .toBe(true);
  });

  test('loads a seeded sprint weekend route', async ({ page }) => {
    const summary = applyScenario('race_partial_results_sprint', {
      namespace: 'scenario__race_partial_results_sprint__pw',
    });

    expect(summary.routes?.webRaceDetail).toBeTruthy();
    expect(summary.race?.name).toBeTruthy();

    await page.goto(summary.routes!.webRaceDetail);

    await expect(
      page.getByRole('heading', { name: summary.race!.name }),
    ).toBeVisible();
    // `tab`, not `button`: the session strip is a real ARIA tablist, so the
    // options carry role="tab". Asserting the role is the point of the check
    // as much as the label is, since it is what makes the strip navigable by
    // arrow key.
    await expect(
      page.getByRole('tab', { name: /Sprint Quali/i }),
    ).toBeVisible();
  });

  test('shows scored-result summaries on a finished seeded race page', async ({
    page,
  }) => {
    const summary = applyScenario('race_finished_scored_h2h_standard', {
      namespace: 'scenario__race_finished_scored_h2h_standard__pw',
    });

    await page.goto(summary.routes!.webRaceDetail);

    await expect(
      page.getByRole('heading', { name: summary.race!.name }),
    ).toBeVisible();
    // Scoring progress is public, so the summary renders for a signed-out
    // reader. The points inside it are the viewer's own and would always be
    // "+0 pts" here, so they are withheld rather than shown as a zero.
    const resultsSummary = page.getByTestId('race-results-summary');
    await expect(resultsSummary).toBeVisible();
    await expect(resultsSummary).toContainText('All sessions scored');
    await expect(resultsSummary).not.toContainText('pts');
    await expect(resultsSummary).not.toContainText('Weekend total');

    // Same split for the breakdown: the classification is public, the
    // viewer's per-session points are not.
    await expect(page.getByTestId('session-points-breakdown')).toBeVisible();
    await expect(page.getByText('Session results')).toBeVisible();
    await expect(page.getByText('Session Points Breakdown')).toHaveCount(0);
  });
});
