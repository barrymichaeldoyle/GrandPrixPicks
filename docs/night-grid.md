# Night grid: the look

The design of both apps from the 2027 season. A floodlit night race, drawn like
a casual game: bright yellow, thick ink outlines, helmets with eyes, little
cars, driver codes first, very few words.

Tokens live in `packages/shared/src/tokens.ts`. The drawings live in
`packages/shared/src/gridArt.ts` and are rendered by `components/night/` in
each app. Web and mobile use the same component names on purpose: change one,
change the other.

## Rules

1. **No blue in the interface.** Blue appears only as a team colour or as a
   colour a player chose for their car.
2. **Yellow is for what you press, what is next, and you.** Your own row is a
   solid yellow row. Titles are yellow with an ink drop.
3. **Ink outlines, no hairlines, no blur shadows.** Anything you press has a
   4px ink outline, a round corner and a darker inner bottom edge, and it
   squashes when pressed. Chips and code plates use 3px.
4. **Codes first.** A driver is their code on a team-colour plate, usually with
   their helmet and flag. Full names are for reading text and duels.
5. **A flag sits beside what it belongs to.** The host country's flag goes with
   the race name or its dates, never next to a driver's name.
6. **Say less.** One heading, one action. No helper text, taglines or restated
   sections. If a picture says it, do not write it too. `product-voice.md`
   still applies to every word.
7. **Sentence case.** Capitals only for driver, team and session codes.
8. **One typeface**, Rubik. 900 for titles, codes and numbers, 700 for labels,
   400 for reading. Numbers are tabular.
9. **No cards inside cards.** Panels sit on the night, rows sit in panels.
10. **Faces mean something.** Happy: full points or a win. Plain: some points.
    Crossed out: none. Sad: lost a duel. Never use a mood to comment on news.
11. **Motion is small and physical.** Squash, hop, shake, drive. All of it
    stops under reduced motion, and nothing waits for it.

## Points

5 is purple, 3 is green, 1 is yellow, 0 is red (`resultExact`, `resultNear`,
`resultTop5`, `resultMiss`), always as a number in a ball. The number carries
the meaning; the colour only helps.

## Players

Every player has a helmet colour and a car colour (`playerPaint.ts`). They
start on a pair settled by their user id and can change both under "Your car".
The choice is `users.helmetColor` and `users.carColor` (paint ids, unset until
chosen), written by `users.setMyCarColors`.
The helmet stripe takes the car's colour. Standings are a track: each player is
a car, placed by points. Web also shows a player's photo on their profile;
mobile shows only the car.

### Accessories

One thing a player can wear on their helmet, chosen under Extras in the car
editor (`AccessoryPicker`, web and mobile) and stored as `users.accessory`. The
list is `packages/shared/src/accessories.ts`, the drawings are `accessoryArt.ts`.

- **Earned from scores, never granted by hand.** `convex/accessories.ts` works
  every rule out again after a session is scored, so a corrected result gives
  and takes back. Earned ones are rows in `userAccessories`.
- **The helmet makes the room.** It shrinks inside its own box until the hat
  fits, so nothing around it moves. Art must still read at 40px.
- **Season crowns never come back.** Each season gets its own design. 2026 is
  gold, silver and bronze for the final top three, and its plate is for anyone
  who played. A crown puts itself on unless the player has chosen before, and
  the profile names the finish under the car.
- **Silhouettes are only for what can still be earned.** Tapping one
  rings it softly and says how; tapping it again goes back to what is worn.
  The one being worn says how it was earned.
- **No points, tiers or shop.**

To add one: an id, a drawing, a rule, then run
`scripts/gpp.mjs run accessories:backfill '{}' --prod --apply`, which rings no bells.
`accessories:inspect` shows who holds what.

## Reading pages

Race guides, guides, rules and policies are long text, so they use the reading
theme (`rd-*` tokens): warm dark by default, cream when the device asks for
light. A red and cream kerb marks where the game stops and the reading starts.
Titles, results and buttons above the kerb stay in the night.

## Big windows in the app

iPad and the iPhone Duo get the phone's screens drawn bigger, not a phone in the
middle of a dark field. The rules are in `apps/mobile/src/lib/layout.ts`.

- **Art grows with its column.** `useArtScale` is 1 on every phone and goes to
  1.6. The podium, circuit, start lights, a race's name, the duel cards and the
  standings' cars all take it. New art should too.
- **Two columns from 840pt** (`TwoPane`, `paneWidths`), with a gap between them
  and no line. A tab's title stands over the column, not at the window's edge.
- **The lamps hang further in**, clear of the clock and battery, and the crowd
  stays on every screen, so what is left empty reads as a dark stand.
- **Side insets are the Duo's.** `NightScreen` pads the screen clear of the clock
  and camera strip; measure with `useContentWidth`, never the raw window width.

## News pictures

A story shows who its headline is about (`newsSubject.ts`): whoever is named
first, plus anyone joined by "and". A driver gets their helmet and code, a team
gets an empty car and its name, anything else gets a topic picture. Tagged
drivers never choose the picture: they are only mentioned.

## The mark

The yellow helmet (`BrandMark`). Two drawings: the plain helmet for icons and
profile pictures, and `brandMarkShapes` with a bigger visor for small sizes.
`render-logo-png.mts` draws every logo file. App icons need its `--mobile` flag,
which is only for cutting a store build.

The header logo blinks once, just after the page loads, and again when its link
is hovered or focused (`.brand-blink`). In the app it blinks once after opening
(`useBlinkOnOpen`). Everywhere else the mark stays still.

## Share images

Link previews and social cards (`apps/web/src/lib/og/`) use the same drawings:
`kit.ts` turns `gridArt.ts` into SVG for satori, `templates.ts` lays out the
cards. Helmets there have no number, because the images render without fonts.

## All picks

After a session locks: one helmet per player stacked over each driver, drivers
in finishing order, yours in your own colours at the front. Past 20 players
each helmet stands for a share, with the real count on top.
