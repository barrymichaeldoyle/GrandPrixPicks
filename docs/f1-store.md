# F1 Store links

Grand Prix Picks earns commission from the official F1 Store through Impact
(campaign 11910). Web only for now.

## The link

Every button goes through `/go/f1-store` (`apps/web/server/lib/f1Store.ts`),
which picks the visitor's regional shop from Cloudflare's country header. The
bare Impact link always opens the EU shop. Links are `rel="sponsored"`, and the
card says it is an affiliate link before its heading.

## The card

`RaceWriteupStoreCard` (`RaceWriteupStoreLink.tsx`) closes the news on a race
page and sits under the grid on `/f1-2027-driver-line-up`. It loads
`/api/f1-store/items` after the page, because pages are cached for every
country at once.

| Visitor's shop has          | Heading                       | Under it                             |
| --------------------------- | ----------------------------- | ------------------------------------ |
| A store-wide sale           | Up to 60% off at the F1 Store | End date, then merch or team colours |
| Race merch, no sale         | Race merch at the F1 Store    | Up to three products                 |
| Neither, or the read failed | Team kit at the F1 Store      | Team colours                         |

`RaceWriteupStoreLink` (the footer line) and `F1StorePageLink` (products in a
guide) do not announce sales.

## Products

`storeProducts.ts` syncs products every six hours for the pages listed in
`STORE_PRODUCT_PAGES`. A page whose search fails keeps its previous rows.

## Sales

`storeSales.ts` reads the campaign's deals every six hours. Nobody edits the
card when a sale starts or ends.

- **Which deals count:** store-wide, "up to N percent", with an end date, no
  promo code and no minimum spend. Anything else is ignored, because the card
  could not state it in full.
- **Which shops show it:** a deal does not name its regions. The sale shows only
  in a catalog with something in stock at the advertised discount. The US shop
  has no catalog, so US visitors never see a sale.
- **When it stops:** the API route and the browser both check the end date, so
  a failed sync cannot leave a finished sale up.
- **Wording:** ours, from the percentage and the date. The store's own headline
  is not used.

Run it by hand with `scripts/gpp.mjs run storeSales:sync '{}' --prod --apply`.

## Measuring

`race_writeup_store_link_clicked` carries `placement`, `page` and `product`,
plus `sale: true` when the card was announcing a sale (since 2027-01-01).
Impact reports the purchases.
