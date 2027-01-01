/**
 * Who a headline is about, for the picture beside it.
 *
 * The subject is whoever the headline names first, plus anyone joined to them
 * by "and". A story's tagged drivers are only people it mentions: "Red Bull
 * used Hadjar to hold Antonelli" is tagged Antonelli and is about Red Bull.
 */
export type NewsSubjectDriver = {
  code: string;
  /** The name a headline uses, usually the surname. */
  lastName: string;
};

export type NewsSubject =
  | { kind: 'drivers'; codes: string[] }
  | { kind: 'teams'; teams: string[] }
  | { kind: 'topic' };

const TEAM_WORDS: Record<string, string> = {
  'Red Bull Racing': 'Red Bull',
};

function escape(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function fold(text: string) {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

/** The name a headline uses: "Carlos Sainz Jr." is Sainz. */
export function headlineName(driver: {
  displayName: string;
  familyName?: string;
}): string {
  return (
    driver.familyName ??
    driver.displayName
      .replace(/[\s,]+(?:Jr|Sr)\.?$/i, '')
      .trim()
      .split(/\s+/)
      .at(-1) ??
    driver.displayName
  );
}

export function teamShortName(team: string): string {
  return TEAM_WORDS[team] ?? team;
}

export function newsSubject(
  headline: string,
  drivers: ReadonlyArray<NewsSubjectDriver>,
  teams: ReadonlyArray<string>,
): NewsSubject {
  const text = fold(headline);
  const names = [
    ...drivers.map((driver) => ({
      word: driver.lastName,
      kind: 'drivers' as const,
      value: driver.code,
    })),
    ...teams.map((team) => ({
      word: teamShortName(team),
      kind: 'teams' as const,
      value: team,
    })),
  ];
  const hits = names
    .flatMap(({ word, kind, value }) => {
      const match = new RegExp(`\\b${escape(fold(word))}\\b`, 'u').exec(text);
      return match
        ? [{ at: match.index, end: match.index + match[0].length, kind, value }]
        : [];
    })
    .sort((a, b) => a.at - b.at || b.end - a.end);

  // "Bearman's Haas" is the car, whoever is driving it.
  const first = hits.find(
    (hit) =>
      hit.kind === 'teams' ||
      !hits.some(
        (team) =>
          team.kind === 'teams' &&
          /^['’]s? $/.test(text.slice(hit.end, team.at)),
      ),
  );
  if (!first) {
    return { kind: 'topic' };
  }
  const values = [first.value];
  let end = first.end;
  for (const hit of hits.slice(hits.indexOf(first) + 1)) {
    if (values.length === 2 || hit.kind !== first.kind) {
      break;
    }
    if (!/^(?:, | and |, and )$/.test(text.slice(end, hit.at))) {
      break;
    }
    values.push(hit.value);
    end = hit.end;
  }
  return first.kind === 'drivers'
    ? { kind: 'drivers', codes: values }
    : { kind: 'teams', teams: values };
}
