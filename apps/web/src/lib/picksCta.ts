import type { SeasonPicksPhase } from '@grandprixpicks/shared/startLights';

/**
 * Copy for the picks call to action that closes a public page.
 *
 * The public pages were terminal for conversion: a reader who finished
 * `/f1-standings` or a guide could reach six other reference pages and never a
 * surface that takes a pick. This is the one panel that ends them, so it has to
 * read correctly in three different situations rather than one.
 *
 * Kept pure and separate from the component so the wording is unit-testable and
 * so the three states are visible in one place when they are edited.
 */
export type PicksCtaState = 'signed-out' | 'no-picks' | 'has-picks';

export type PicksCtaCopy = {
  heading: string;
  body: string;
  action: string;
};

/**
 * Without a venue the heading names the round instead of repeating the button
 * beneath it: "Make your picks" in both places is the same four words twice
 * inside one small panel. With a venue the two already differ enough to stand.
 *
 * A signed-out reader can build a top five without an account but cannot keep
 * one: the draft is held locally and submitted after sign-in. Saying so here is
 * the honest version of the invitation — the alternative ("no account needed")
 * reads as a promise the save step then breaks.
 */
export function picksCtaCopy(
  state: PicksCtaState,
  venueName?: string,
): PicksCtaCopy {
  switch (state) {
    case 'signed-out':
      return {
        heading: venueName
          ? `Make your ${venueName} picks`
          : "This weekend's picks",
        body: 'Rank five drivers for each session. Saving them needs a free account.',
        action: 'Make your picks',
      };
    case 'no-picks':
      return {
        heading: venueName
          ? `Make your ${venueName} picks`
          : "This weekend's picks",
        body: 'Rank five drivers for each session. You can change them until each session locks.',
        action: 'Make your picks',
      };
    case 'has-picks':
      return {
        heading: venueName
          ? `Your ${venueName} picks are in`
          : 'Your picks are in',
        body: 'You can change them until each session locks.',
        action: 'Review your picks',
      };
  }
}

/** Between seasons: what the panel says and what it offers. */
export type OffSeasonPicksCtaCopy = {
  heading: string;
  body: string;
  /**
   * A button to the surface that takes season picks, the reminder form inline,
   * or null when there is nothing for this reader to do yet.
   */
  action:
    | { kind: 'link'; label: string; href: string }
    | { kind: 'reminder' }
    | null;
};

/**
 * The panel between seasons, when there is no weekend to pick.
 *
 * Its usual copy ("This weekend's picks", "Make your picks") pointed at a
 * picker that had nothing to open for three months. Instead it says what comes
 * next. Before season picks open a signed-out reader gets the reminder form
 * right here: it used to be a link to the landing page's form, and in December
 * 2026 that link had no clicks while these pages took most of the traffic. A
 * signed-in reader has nothing to do yet, so there is nothing to press (their
 * dashboard shows season picks the moment they open). While season picks are
 * open, both are sent to the surface that takes them: the landing page's
 * button, or the dashboard's card.
 */
export function offSeasonPicksCtaCopy(
  picks: SeasonPicksPhase | null,
  season: number,
  signedIn: boolean,
): OffSeasonPicksCtaCopy {
  const what = `Predict the ${season} championship Top 5 and every team-mate battle`;
  const reminder = signedIn ? null : ({ kind: 'reminder' } as const);
  if (picks?.phase === 'open') {
    return {
      heading: 'Season picks are open',
      body: `${what} before testing starts on ${picks.locks}.`,
      action: { kind: 'link', label: 'Make your season picks', href: '/' },
    };
  }
  if (picks?.phase === 'soon') {
    return {
      heading: picks.opens
        ? `Season picks open on ${picks.opens}`
        : 'Season picks open soon',
      body: `${what} before testing starts on ${picks.locks}.`,
      action: reminder,
    };
  }
  return {
    heading: `${season} picks open soon`,
    body: 'Rank five drivers for each session of every Grand Prix weekend.',
    action: reminder,
  };
}
