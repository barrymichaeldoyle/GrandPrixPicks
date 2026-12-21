# Formula 1 Race Weekend for TRMNL

Follow the Formula 1 race weekend on a TRMNL display: session times in your
time zone, weather forecasts, practice and qualifying results, the confirmed
starting grid, race results, and weekend news. Between seasons, follow the
Formula 1 news, with the new season's first race, the dates of pre-season
testing, and the car launches and livery reveals before it.
Choose metric or imperial units. No account required.

From [GrandPrixPicks.com](https://grandprixpicks.com).

**[Preview the screens](https://grandprixpicks.com/trmnl)** on TRMNL OG,
TRMNL X and TRMNL Frame, in landscape or portrait, with different palettes and
headline counts.
[Install it from the TRMNL Recipes directory](https://trmnl.com/recipes/485545).

## Source files

| File                                                     | Purpose                                               |
| -------------------------------------------------------- | ----------------------------------------------------- |
| [src/full.liquid](src/full.liquid)                       | Full-screen layout                                    |
| [src/half_horizontal.liquid](src/half_horizontal.liquid) | Top or bottom half                                    |
| [src/half_vertical.liquid](src/half_vertical.liquid)     | Left or right half                                    |
| [src/quadrant.liquid](src/quadrant.liquid)               | Quarter-screen layout                                 |
| [src/shared.liquid](src/shared.liquid)                   | Shared Liquid templates, used by every layout         |
| [src/settings.yml](src/settings.yml)                     | Polling configuration, units selector, and About text |
| [.trmnlp.yml](.trmnlp.yml)                               | Local preview configuration                           |

This directory contains the display templates. The data endpoint lives in the
same monorepo:

- [Polling endpoint](../web/server/routes/api/trmnl/weekend.get.ts)
- [Payload builder](../web/src/lib/trmnl/payload.ts)
- [Preview renderer](../web/src/lib/trmnl/render.ts)
- [Product specification and publishing notes](../../docs/trmnl-plugin-specification.md)

TRMNL polls this public URL and renders the JSON with these Liquid templates:

```text
https://grandprixpicks.com/api/trmnl/weekend?tz={{ trmnl.user.time_zone_iana }}&locale={{ trmnl.user.locale }}&units={{ units }}
```

## Preview and validation

The website preview renders these same Liquid files. With the monorepo's
development environment configured, run `pnpm dev` from the repository root
and open `http://localhost:3000/trmnl`.

Run the renderer tests from the repository root:

```sh
pnpm --filter @grandprixpicks/web test src/lib/trmnl/render.test.ts
```

For TRMNL's local tooling, see [trmnlp](https://github.com/usetrmnl/trmnlp).
Run it from this directory so it finds `.trmnlp.yml` and `src/`.
Check the final result in TRMNL's own preview and on a device as well.

### Local linting

The official `trmnlp` CLI checks plugin markup and settings against TRMNL best
practices. This directory pins Ruby in `.ruby-version`, which mise selects
automatically. From the repository root, run:

```sh
cd apps/trmnl
mise install
gem install trmnl_preview
trmnlp lint
```

The command exits nonzero when it finds issues. It does not publish the plugin.
TRMNL also runs CHEF during public submission; local linting does not replace
that check or the human review.

## Keeping TRMNL in sync

GitHub Sync is connected: edits saved in TRMNL arrive as commits from
`trmnl-sync[bot]` ("Updated from TRMNL"). The About text comes from the
`custom_fields` block in `src/settings.yml`, and the public recipe page text
from its top-level `recipe_overview`, which must stay at 100+ words or TRMNL
serves the recipe page `noindex`.

`trmnlp` is not installed globally. It needs the Ruby pinned in
`.ruby-version`, so run it from this directory after the setup under Local
linting, plus `trmnlp login` once for the API key.

The connection uses a subdirectory of this repository:

- **Repository:** `barrymichaeldoyle/GrandPrixPicks`
- **Folder in the repository:** `apps/trmnl` (not `apps/trmnl/src`)

TRMNL appends `src/` to that folder. Saving in TRMNL automatically creates a
GitHub commit; a push to GitHub makes an import available in TRMNL, but does
not automatically update the plugin. See the
[official GitHub Sync guide](https://help.trmnl.com/en/articles/15977899-github-sync).

Keep changes in the repo first, review them in the preview, then import them
into TRMNL. After an edit made in TRMNL, pull its generated commit before
making further local changes.

Import before saving anything in TRMNL. A save there, even a setting such as
dark mode, commits TRMNL's whole copy of the plugin, so one made before the
import writes the old templates back over the repo's. That happened on
3 October 2026: turning on dark mode reverted a day of template changes, and
they were restored by hand from the commit before it. GitHub Sync covers the plugin files; it does
not deploy the website or its polling endpoint.

## License

The plugin's original design, Liquid markup, settings, documentation, and
dedicated rendering and data code are licensed under
[Creative Commons Attribution 4.0 International (CC BY 4.0)](LICENSE), matching
[TRMNL's plugin licensing terms](https://trmnl.com/plugin-license).
You may share and adapt this work, including commercially, with attribution,
a link to the license, and an indication of changes.

Suggested attribution: **Formula 1 Race Weekend by Barry Michael Doyle / GrandPrixPicks.com**,
with a link to [this source directory](https://github.com/barrymichaeldoyle/GrandPrixPicks/tree/main/apps/trmnl).
The [license file](LICENSE) lists the covered paths. Other parts of the monorepo
retain the [repository's default license](../../LICENSE); third-party assets,
dependencies, and data retain their own terms.

For plugin questions, contact [barry@barrymichaeldoyle.com](mailto:barry@barrymichaeldoyle.com).
