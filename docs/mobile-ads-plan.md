# Mobile ads and the Supporter purchase

Status: proposed, nothing built. Discussed 2027-01-01. The numbers and limits
are starting points, not decisions.

The aim is a small extra income (about $10 a month would be good) from the
occasional quiet ad, and one purchase that removes ads for good.

## Supporter

One purchase, about $4.99, once. It gives:

- no ads, permanently, on iOS and Android
- a helmet accessory only supporters can wear (suggested: a pit crew headset)

Notes for building it:

- Keep it out of `resolvePlan`: `pro` raises league limits and expires each
  season.
- The server has to know who paid, because other players and the website show
  the accessory. A refund takes it away.
- Keep it out of `PLAYER_ACCESSORIES` in `accessories.ts`. Those are settled
  from scores after every session and revoked when the rule is not met.
- Label it "Supporter", so it does not read as an achievement.
- Apple needs a visible "Restore purchases".
- RevenueCat's Expo guide tells CocoaPods builds to stay on SDK 11.
  `expo-iap` is the alternative. Choose when building.

## The ad

- One labelled AdMob native card in the signed-in Home feed, after the sixth
  group and never beside news.
- Only for adults with picks on at least two race weekends. At most one a day
  and two a race weekend.
- Never while picks are missing in an open session, in the hour before a lock,
  between seasons, for supporters, or for anyone managing family players.
- Non-personalised requests only. None at first where Google requires consent.
- Ask for an age band only when a player is about to become eligible. No ads for
  under-18s or unknown ages.
- A remote switch, off by default. Loading, offline and errors all mean no ad.

`FeedScreen` looks up `startsWeekend[index]` by list position, so render the
card inside a row rather than inserting it into `groups`.

## F1 Store card in the app

Uses the same products and sales as the web card (`docs/f1-store.md`). Start in
More. If it goes on Home, it shares the ad's place and limits, and supporters do
not see it there.

## Order

1. Ship Supporter and the ad card together in the next release that needs a
   store build anyway, with ads switched off. New native packages change the
   Expo fingerprint, so updates from `main` stop reaching older builds.
2. Sell Supporter for the accessory, with "no ads" included.
3. Switch ads on during the season, at roughly 1,000 returning players (a guess
   at what $10 a month takes). Switch off if fewer players finish their picks or
   come back.

## Before release

- The existing AdMob account covers sign-up. The app still needs its own AdMob
  review, and `app-ads.txt` on grandprixpicks.com.
- The privacy policy says "We do not show advertising". Update it, and name
  Google and the purchase provider.
- Update `advertising` in `store.config.json`, Apple's privacy labels, and
  Play's "Contains ads", Data safety and advertising ID forms. Affiliate cards
  may count as ads on Play; no clear rule was found, so declare them.
- Give the store review account access to both the ad and the purchase.
