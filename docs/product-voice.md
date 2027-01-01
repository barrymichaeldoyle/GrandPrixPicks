# Product voice

Grand Prix Picks sounds like a knowledgeable Formula 1 fan explaining something
clearly. It does not sound like a marketer, commentator, or assistant.

This guide is the source of truth for user-facing copy across web, mobile,
emails, notifications, metadata, and social cards. Product facts in `PRODUCT.md`
and domain terminology in the codebase still take precedence.

## Before writing

Decide what the person needs from the text:

1. The one fact they need now.
2. The action they can take next.
3. Any detail that changes that action.
4. For editorial pages, the context or event story a fan came to read.

If a line does none of those jobs, remove it. Do not invent helper text,
headings, taglines, or explanatory prose just to make a surface feel complete.

## Default rules

- State the useful fact directly.
- Prefer familiar Formula 1 terminology.
- Use the fewest words that preserve the meaning.
- Say each idea once.
- Use one term consistently for the same concept.
- Call that half of the game "team-mate picks" ("Team-mates" where space is tight),
  never Head-to-Head, H2H or duels. "Team-mate battles" is the stats page and the
  contest itself; "head-to-head" stays there as the record's name.
- Use specific verbs for actions and links.
- Make link text understandable without the sentence around it.
- Keep factual distinctions when they affect scoring, deadlines, access, money,
  privacy, or recovery.
- Let the surrounding interface provide context instead of narrating it.
- Read the copy aloud before shipping. If it sounds written rather than spoken,
  rewrite it.

## Avoid

These patterns are warnings, not a mechanical ban. Use one only when it is the
clearest way to express a real distinction.

- Contrast formulas used for emphasis: “X, not Y,” “not just X,” or “it’s not
  X—it’s Y.”
- Generic framing: “Whether you’re…,” “From X to Y…,” or “Everything you need
  to…”.
- Inflated verbs and adverbs: “unlock,” “elevate,” “seamlessly,” and
  “effortlessly” when plain language describes the same outcome.
- Claims such as “simple,” “easy,” “fast,” or “powerful” that the interface can
  demonstrate instead.
- Redundant headings followed by prose that repeats them.
- Bold fragments that restate the sentence immediately before them.
- Vague links such as “Learn more,” “Read more,” or “Click here” when the
  destination has a useful name.
- Commentary about the experience instead of information needed to use it.
- Friendly filler in errors, confirmations, empty states, and loading states.
  The sign-in curtains are the one sanctioned exception: they cover a wait
  nobody asked for, so they name a pit-lane job in progress ("Changing tyres",
  "Warming the brakes") picked at random per load. The list and the rules for
  adding to it are in `apps/web/src/lib/loadingPhrases.ts`. A curtain that
  reports a real system state still says so plainly: the auth handoff is
  "Signing you in", not a joke.

## Examples

### Scoring

Avoid:

> A penalty moves where a driver starts, not where they were classified.  
> **How each session is scored**

Prefer:

> Grid penalties don’t change qualifying results.  
> **How scoring works**

### Result changes

An amendment note is read by people whose score just moved, and the fastest
available reading has to be the true one. Lead with the movement, then the
reason. A note that opens on the ruling makes the reader parse a clause before
they learn who gained and who lost, and a name next to a verb reads as its
subject.

Avoid:

> The FIA International Court of Appeal reinstated Gasly's two five-second
> penalties. Hadjar takes third.

Prefer:

> Gasly drops to seventh and Hadjar takes third. The FIA International Court of
> Appeal reinstated Gasly's two five-second penalties.

### Access

Avoid:

> Unlock more spots to keep joining leagues this season.  
> **Unlock more leagues**

Prefer:

> You’ve used all five public league spots.  
> Leave one to join another.

### Empty states

Avoid:

> Your predictions will appear here once you begin your Grand Prix Picks
> journey.

Prefer:

> No picks yet.

Add an action only when the person can take one from that state.

### Errors

Avoid:

> Something went wrong. Please try again later.

Prefer copy that names the failed action and a real recovery path:

> Your picks weren’t saved. Try again.

Do not invent a cause or promise when the system does not know one.

## Race write-ups

Write connected prose for a Formula 1 fan. Keep the technical terms that help,
but explain their consequences in natural sentences. Brevity must not turn the
copy into fragments or slogans.

Avoid:

> Ride height is the tell. A worn plank is a disqualification.

Prefer:

> Teams may raise the car to stop the floor scraping through the banking.
> If the plank wears beyond the permitted limit, the car can be disqualified.

Separate observed facts, estimates and interpretation. A setup change does not
prove a team's motive, and a difficult corner does not make a crash inevitable.
Do not turn every paragraph into advice about picks. History, special liveries,
tributes and local stories can make a race preview worth reading in their own
right. Follow `docs/race-news.md` for where each kind of story is published.

Use sentence case for explanatory captions, including tyre-scale labels such
as “Lasts longer” and “More grip”. Read headings and practice notes aloud as a
continuous passage, not as isolated labels.

## Line breaks

How copy wraps is a writing problem before it is a CSS one. A heading that
splits into one long line and one short one, or a paragraph whose last line
carries three words, reads as an accident on every screenshot.

The stylesheet already sets the default: headings balance, prose avoids
orphans, and centred prose balances (`apps/web/src/styles.css`, base layer). No
surface needs to opt in, and nothing should be hand-tuned with `<br>`.

What the writing still has to do:

- Keep each sentence short enough to be one line at the width it is shown.
  Centred copy in a card or an empty state is roughly 40 characters wide; hero
  subtext is 48.
- Author the break yourself only for hero-scale type, where balance evens the
  lines without reading the phrase. Use one `block` span per clause and keep
  the whitespace between the spans, or the accessible name loses the space (see
  `LandingHero`).
- In ledes and other short copy, don't leave the first word or two of a sentence
  at the end of a line ("session. The / closer you are"). Tie them to the next
  word with a non-breaking space (`The&nbsp;closer`, `\u00a0` in a string). Leave
  long paragraphs alone.
- Say it in fewer words instead of adding a break. Every ragged line reported so
  far shortened cleanly.

## Review checklist

- Does every line supply a fact, an action, or decision-changing context?
- Is any idea repeated by a heading, body line, or link?
- Can a sentence begin with its main point instead of a setup clause?
- Is a contrast construction doing real explanatory work, or adding drama?
- Would a regular Formula 1 fan use these words in conversation?
- Is the terminology factually correct for the session and scoring rule?
- Does the text still work at mobile width and when read out of context?
- Does each line end on a clause at the width the surface actually renders?
- Are errors and blocked states clear about what happened and what to do next?

## Automated check

Run `pnpm copy:audit` from the repository root. It reports likely synthetic-copy
patterns in product UI source and always exits successfully. A warning requires
editorial judgment; it does not prove the copy is wrong.

When a flagged phrase is deliberately the clearest wording, add
`copy-audit-ignore` on the same line or the line immediately before it. Use the
exception sparingly and let the surrounding code or comment explain the factual
need.
