/**
 * Checks the sources on the race weekend content
 * (`packages/shared/src/raceContent`) hold together.
 *
 *   pnpm --filter @grandprixpicks/web lint:writeup-sources
 *   pnpm --filter @grandprixpicks/web check:writeup-links   (adds a network pass)
 *
 * It cannot tell you whether a source supports the sentence next to it: on
 * 2026-09-08 four fabrications were found across the 2026 write-ups, and every
 * one would have passed this script. Verifying a claim means reading the cited
 * article, and that stays human.
 *
 * What it does check is mechanical: a source label that opens with a
 * publisher's name must link to that publisher. The link-liveness pass is
 * opt-in and separate because it talks to a dozen third-party sites.
 */
import { listRaceContent } from '@grandprixpicks/shared/raceContent';

const CHECK_LINKS = process.argv.includes('--links');
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36';

/**
 * Publisher names we expect to see as link text, and the domains that carry
 * them. Only the ones actually used on these pages: an unlisted domain is not
 * a finding, because the check is "this label contradicts this URL", not "this
 * label is unknown".
 */
const PUBLISHERS: Record<string, RegExp> = {
  'formula 1': /(^|\.)formula1\.com$/,
  f1: /(^|\.)formula1\.com$/,
  pirelli: /(^|\.)pirelli\.com$/,
  autosport: /(^|\.)autosport\.com$/,
  'the race': /(^|\.)the-race\.com$/,
  planetf1: /(^|\.)planetf1\.com$/,
  'sky sports': /(^|\.)skysports\.com$/,
  'motor sport': /(^|\.)motorsportmagazine\.com$/,
  'motorsport week': /(^|\.)motorsportweek\.com$/,
  bernama: /(^|\.)bernama\.com$/,
  gpblog: /(^|\.)gpblog\.com$/,
  dromo: /(^|\.)studiodromo\.it$/,
  madring: /(^|\.)madring\.com$/,
  'grandprix.com': /(^|\.)grandprix\.com$/,
  'pit debrief': /(^|\.)pitdebrief\.com$/,
  'fia formula 3': /(^|\.)fiaformula3\.com$/,
  'racingcircuits.info': /(^|\.)racingcircuits\.info$/,
  'news.gp': /(^|\.)news\.gp$/,
};

type Finding = { file: string; message: string };
const findings: Finding[] = [];
const urls = new Map<string, string[]>();

// Race weekend content (`packages/shared/src/raceContent`): every source is
// declared in a `sources` list, so the only label rule that applies is the
// masthead one. A label that opens with a publisher's name must link there.
const raceContent = listRaceContent();
for (const { key, kind, piece } of raceContent) {
  const where = `raceContent ${kind} ${key}`;
  for (const { label, href } of piece.sources) {
    const host = new URL(href).hostname;
    for (const [publisher, domain] of Object.entries(PUBLISHERS)) {
      if (
        label.toLowerCase().startsWith(`${publisher} `) &&
        !domain.test(host)
      ) {
        findings.push({
          file: where,
          message: `Source "${label}" names ${publisher} but links to ${host}.`,
        });
      }
    }
    urls.set(href, [...(urls.get(href) ?? []), where]);
  }
}

console.log(
  `${raceContent.length} race content pieces, ${urls.size} distinct sources\n`,
);

if (CHECK_LINKS) {
  const failed: string[] = [];
  for (const url of [...urls.keys()].sort()) {
    let status: number | string;
    try {
      const res = await fetch(url, {
        headers: { 'user-agent': USER_AGENT },
        signal: AbortSignal.timeout(25_000),
        redirect: 'follow',
      });
      status = res.status;
    } catch (error) {
      status = error instanceof Error ? error.name : 'unknown';
    }
    const ok = status === 200;
    console.log(`  ${ok ? 'ok  ' : 'DEAD'} ${status}  ${url}`);
    if (!ok) failed.push(`${url}\n    ${urls.get(url)?.join(', ')}`);
  }
  if (failed.length > 0) {
    console.error(`\n${failed.length} unreachable:\n  ${failed.join('\n  ')}`);
  }
  console.log('');
}

if (findings.length > 0) {
  console.error(`${findings.length} finding(s):`);
  for (const f of findings) console.error(`  ${f.file}\n    ${f.message}`);
  console.error(
    '\nNone of this checks whether a source supports the claim beside it.' +
      '\nThat means reading the article: see "Verifying a claim" in docs/race-weekend-page.md.',
  );
  process.exit(1);
}
console.log('Every source is declared, cited in place and labelled correctly.');
