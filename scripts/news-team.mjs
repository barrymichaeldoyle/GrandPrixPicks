/**
 * The team a news story names but was not given.
 *
 * A story's colour comes from its `team`, or (race news only) from the
 * drivers in `driverCodes` when they all drive for one team. Nothing reads
 * the headline, so "Herta turned down Cadillac's reserve role" and "FIA
 * unveils a Global Kart, with Antonelli as ambassador" went out grey in
 * December 2026 when both plainly belonged to a team. Over the off-season
 * nearly every story is global news, so nearly every one depends on `team`.
 *
 * `gpp news publish` asks this for every story that would render without a
 * team. It names a team only when the text points at exactly one: a story
 * about two teams is neutral on purpose (see `newsTeam` in
 * `packages/shared/src/newsTeam.ts`), so suggesting either would be wrong.
 * When the body names several, the headline decides: "Lambiase joins McLaren
 * as chief racing officer" went out grey because its body also named Red
 * Bull, Aston Martin and Verstappen, the teams he and his successors left.
 */

/** Shorter names the press uses for a team, beside its full name. */
const TEAM_ALIASES = {
  'Red Bull Racing': ['Red Bull'],
};

/**
 * @param {string} headline
 * @param {string} body
 * @param {string[]} teams
 * @param {{ name: string, team: string | null | undefined }[]} drivers
 * @returns {{ team: string, names: string[] } | null}
 */
export function suggestStoryTeam(headline, body, teams, drivers) {
  return (
    suggestTeam(`${headline}\n${body}`, teams, drivers) ??
    suggestTeam(headline, teams, drivers)
  );
}

/**
 * @param {string} text headline and body
 * @param {string[]} teams team names, as keyed in `tokens.ts`
 * @param {{ name: string, team: string | null | undefined }[]} drivers
 *   the roster, by family name
 * @returns {{ team: string, names: string[] } | null}
 */
export function suggestTeam(text, teams, drivers) {
  const found = new Map();
  const note = (team, name) => {
    if (!team || !teams.includes(team)) {
      return;
    }
    const names = found.get(team) ?? [];
    if (!names.includes(name)) {
      names.push(name);
    }
    found.set(team, names);
  };
  for (const team of teams) {
    for (const name of [team, ...(TEAM_ALIASES[team] ?? [])]) {
      if (mentions(text, name)) {
        note(team, name);
      }
    }
  }
  for (const driver of drivers) {
    if (driver.name && mentions(text, driver.name)) {
      note(driver.team, driver.name);
    }
  }
  if (found.size !== 1) {
    return null;
  }
  const [[team, names]] = found;
  return { team, names };
}

function mentions(text, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}])${escaped}($|[^\\p{L}])`, 'u').test(text);
}
