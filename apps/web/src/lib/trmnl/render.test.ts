import { describe, expect, it, vi } from 'vitest';

import { TEAM_COLORS } from '@/lib/teamColors';

import { buildTrmnlPayload } from './payload';
import {
  DITHER_SOURCE,
  qrCodeSvg,
  renderTrmnlMarkup,
  TRMNL_FRAMEWORK_VERSION,
  TRMNL_LAYOUTS,
  trmnlScreenDocument,
  trmnlScreenProfile,
} from './render';
import {
  sampleNewsVariant,
  TRMNL_NEWS_COUNTS,
  TRMNL_SCENARIOS,
} from './scenarios';

/**
 * The announcement switch (`SEASON_PICKS_ANNOUNCED_AT`) is off in the code;
 * these tests throw it for 1 January, the day 2027 season picks open.
 */
vi.mock('@grandprixpicks/shared/seasonPicks', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@grandprixpicks/shared/seasonPicks')>();
  const at = Date.UTC(2027, 0, 1);
  return {
    ...actual,
    SEASON_PICKS_ANNOUNCED_AT: at,
    seasonPicksAnnounced: (now: number, announcedAt: number | null = at) =>
      announcedAt !== null && now >= announcedAt,
  };
});

const DARK_OG = {
  device: 'og',
  orientation: 'landscape',
  palette: '2bit',
  theme: 'dark',
} as const;

describe('TRMNL layouts', () => {
  it('falls back to news for missing or unknown focus', () => {
    const friday = TRMNL_SCENARIOS.find((s) => s.id === 'friday')!;
    const populated = {
      ...friday.payload,
      ...sampleNewsVariant(friday.input, 2),
    };
    for (const focus of [undefined, null, '', 'unknown']) {
      const payload = { ...populated, focus } as unknown as typeof populated;
      expect(renderTrmnlMarkup('full', payload)).toContain(
        populated.news[0]!.headline,
      );
    }
  });

  it('renders every layout with missing schedule and news', () => {
    const friday = TRMNL_SCENARIOS.find((s) => s.id === 'friday')!;
    const payload = {
      ...friday.payload,
      focus: null,
      schedule: null,
      news: null,
    } as unknown as typeof friday.payload;
    for (const layout of TRMNL_LAYOUTS) {
      expect(() => renderTrmnlMarkup(layout.id, payload)).not.toThrow();
    }
    // The circuit's map takes the empty news column; without one it says so.
    expect(renderTrmnlMarkup('full', payload)).toContain('id="gpp-lap-full"');
    expect(
      renderTrmnlMarkup('full', {
        ...payload,
        race: { ...payload.race!, lap: null },
      } as typeof payload),
    ).toContain('No news yet.');
  });

  for (const scenario of TRMNL_SCENARIOS) {
    for (const layout of TRMNL_LAYOUTS) {
      it(`renders ${scenario.id} at ${layout.id}`, () => {
        const html = renderTrmnlMarkup(layout.id, scenario.payload);

        // Every layout carries its hero: the lead, the next round's dates, or
        // the off-season's next date.
        const { lead, off_season, between_rounds, race } = scenario.payload;
        expect(html).toContain(
          between_rounds
            ? race!.dates
            : (lead?.value ?? off_season?.agenda[0]?.when ?? ''),
        );
        expect(html).toContain('gpp-accent');
        // News in every slot, the quarter included.
        if (scenario.payload.news.length > 0) {
          expect(html).toContain(
            (scenario.payload.focus === 'grid' && layout.id === 'full'
              ? scenario.payload.grid_news
              : scenario.payload.news)[0]!.headline,
          );
        }
        // An unrendered tag means a template the engine did not know.
        expect(html).not.toMatch(/{%|{{/);
        // A variable a layout forgot to pass. liquidjs renders some missing
        // names as 0 where TRMNL's Ruby Liquid renders nothing, so this is
        // also where the page and the device would quietly disagree.
        expect(html).not.toMatch(
          /class="(?:[^"]*\s)?(?:0|undefined|null)(?=\s|")/,
        );
      });
    }
  }

  it('puts the QR code on every layout that has something to link to', () => {
    for (const scenario of TRMNL_SCENARIOS) {
      for (const layout of TRMNL_LAYOUTS) {
        const html = renderTrmnlMarkup(layout.id, scenario.payload);
        expect(
          html.includes('class="qr-code'),
          `${scenario.id} at ${layout.id}`,
        ).toBe(scenario.payload.has_race || !!scenario.payload.off_season);
        expect(html).not.toContain('Read more');
      }
    }
  });

  it('draws one hero and at most two QR codes, one per orientation', () => {
    for (const scenario of TRMNL_SCENARIOS) {
      for (const layout of TRMNL_LAYOUTS) {
        const html = renderTrmnlMarkup(layout.id, scenario.payload);
        const where = `${scenario.id} at ${layout.id}`;
        expect(html.match(/<svg[^>]*qr-code/g)!.length, where).toBeLessThan(3);
        // The first list row never comes before the hero.
        expect(html.indexOf('gpp-accent w--'), where).toBeGreaterThan(-1);
      }
    }
  });

  it('leads the off-season with the next date and lists the rest', () => {
    const offSeason = TRMNL_SCENARIOS.find((s) => s.id === 'off-season')!;
    const champion = offSeason.payload.standings!.drivers[0]!;
    for (const layout of TRMNL_LAYOUTS) {
      const html = renderTrmnlMarkup(layout.id, offSeason.payload);
      expect(html, layout.id).toContain('Mon 8 Feb');
      expect(html, layout.id).toContain('FW50 livery, London');
      // Testing is on every slot, whatever comes first.
      expect(html, layout.id).toContain('Pre-season testing');
      expect(html, layout.id).toContain('Pre-season testing dates confirmed');
      expect(html, layout.id).not.toContain('gpp-lap-');
      // The season just run is over.
      expect(html, layout.id).not.toContain(champion.name);
      expect(html, layout.id).not.toContain('Make your season picks');
    }
    expect(renderTrmnlMarkup('full', offSeason.payload)).toContain(
      '/flags/bh.svg',
    );
  });

  it('reserves space for testing on the OG and X when more launches are added', () => {
    const { payload } = TRMNL_SCENARIOS.find((s) => s.id === 'off-season')!;
    const season = payload.off_season!;
    const extra = Array.from({ length: 4 }, () => season.agenda[0]!);
    const agenda = [...extra, ...season.agenda];
    const dates = [...extra.map(() => season.dates[0]!), ...season.dates];
    for (const { id } of TRMNL_LAYOUTS) {
      const html = renderTrmnlMarkup(id, {
        ...payload,
        off_season: { ...season, dates, agenda },
      });
      expect(html).toContain('>Pre-season testing</span>');
      expect(html.includes('class="gpp-car"')).toBe(id === 'full');
      expect(html).toContain('class="gpp-news ');
    }
  });

  it("fills a thin news day's column with the circuit map", () => {
    const buildUp = TRMNL_SCENARIOS.find((s) => s.id === 'build-up')!;
    expect(buildUp.payload.news.length).toBeLessThan(4);
    const full = renderTrmnlMarkup('full', buildUp.payload);
    expect(full).toContain(`<path d="${buildUp.payload.race!.lap!.d}"`);
    expect(full).toContain('mask="url(#gpp-lap-full)"');
    for (const layout of TRMNL_LAYOUTS) {
      const busy = {
        ...buildUp.payload,
        ...sampleNewsVariant(buildUp.input, 20),
      };
      // A full news day keeps the room for headlines, all of them offered.
      const html = renderTrmnlMarkup(layout.id, busy);
      expect(html, layout.id).not.toContain('gpp-lap-');
      expect(html, layout.id).toContain('data-overflow="true"');
      expect(html, layout.id).toContain(busy.news[2]!.headline);
    }
  });

  it('asks for season picks while they are open', () => {
    const picks = TRMNL_SCENARIOS.find((s) => s.id === 'season-picks')!;
    for (const layout of TRMNL_LAYOUTS) {
      const html = renderTrmnlMarkup(layout.id, picks.payload);
      expect(html, layout.id).toContain('Make your season picks');
      expect(html, layout.id).toContain(
        'Predict the 2027 championship before 24&nbsp;Feb',
      );
    }
    expect(picks.payload.off_season?.url).toBe(
      'https://grandprixpicks.com/t/picks',
    );
  });

  it('shows news headlines without source or affected session labels', () => {
    const friday = TRMNL_SCENARIOS.find((s) => s.id === 'friday')!;
    const half = renderTrmnlMarkup('half_vertical', friday.payload);
    expect(half).toContain('Rain forecast for qualifying');
    expect(half).not.toContain('Sample weather service');
  });

  it('never leaves an empty news column on a race weekend', () => {
    const buildUp = TRMNL_SCENARIOS.find((s) => s.id === 'build-up')!;
    const empty = {
      ...buildUp.payload,
      ...sampleNewsVariant(buildUp.input, 0),
    };
    for (const layout of TRMNL_LAYOUTS) {
      const html = renderTrmnlMarkup(layout.id, empty);
      expect(html, layout.id).not.toContain('No news yet.');
      expect(html, layout.id).toContain('Quali');
    }
  });

  it('shows the drivers championship in place of an empty news column', () => {
    const buildUp = TRMNL_SCENARIOS.find((s) => s.id === 'build-up')!;
    const offSeason = TRMNL_SCENARIOS.find((s) => s.id === 'off-season')!;
    const input = { ...buildUp.input, standings: offSeason.input.standings };
    const empty = {
      ...buildUp.payload,
      ...sampleNewsVariant(input, 0),
    };
    expect(empty.focus).toBe('standings');
    const full = renderTrmnlMarkup('full', empty);
    expect(full).toContain("Drivers' Championship");
    expect(full).toContain(`>${empty.standings!.drivers[9]!.name}<`);
    expect(full).not.toContain('No news yet.');
    // One column: the sessions and the map take the room.
    expect(renderTrmnlMarkup('half_vertical', empty)).not.toContain(
      "Drivers' Championship",
    );
  });

  it('keeps the starting grid when the news is swapped for samples', () => {
    const raceMorning = TRMNL_SCENARIOS.find((s) => s.id === 'race-morning')!;
    for (const count of TRMNL_NEWS_COUNTS) {
      const variant = sampleNewsVariant(raceMorning.input, count);
      expect(variant.focus, `${count}`).toBe('grid');
      expect(variant.news, `${count}`).toHaveLength(Math.min(count, 20));
    }
  });

  it('uses one responsive dithered flag for OG and X', () => {
    const friday = TRMNL_SCENARIOS.find((s) => s.id === 'friday')!;
    const html = renderTrmnlMarkup('full', friday.payload);
    expect(html).toContain('class="image image-dither shrink-0 w--auto');
    expect(html.match(/<img[^>]+src="[^"]*flags[^"]*"/g)).toHaveLength(1);
    expect(html).not.toContain('image-gray-x');
  });

  it('says there is no race when a payload has no off-season', () => {
    const offSeason = TRMNL_SCENARIOS.find((s) => s.id === 'off-season')!;
    const html = renderTrmnlMarkup('full', {
      ...offSeason.payload,
      off_season: null,
    });
    expect(html).toContain('No race scheduled.');
  });

  it('shows the top ten, news and next race once the race is in', () => {
    const finished = TRMNL_SCENARIOS.find((s) => s.id === 'finished')!;
    const full = renderTrmnlMarkup('full', finished.payload);
    const rows = finished.payload.result!.rows;
    expect(full).toContain(`>${rows[9]!.code}<`);
    expect(full).not.toContain(`>${rows[10]!.code}<`);
    expect(full).toContain('>1:17:32.207<');
    expect(full).toContain('>+2.873<');
    expect(full).toContain('Next race');
    expect(full).toContain(finished.payload.next_race!.name);
  });

  it('writes a gap on one line', () => {
    // A no-break space: a plain one let the gap cell wrap to "+1" over "lap".
    const finished = TRMNL_SCENARIOS.find((s) => s.id === 'finished')!;
    const result = finished.payload.result!;
    const lapped = {
      ...finished.payload,
      result: {
        ...result,
        rows: result.rows.map((row, i) =>
          i === 9 ? { ...row, gap: '+1 lap' } : row,
        ),
      },
    };
    expect(renderTrmnlMarkup('full', lapped)).toContain('>+1&nbsp;lap<');
  });
});

describe('trmnlScreenDocument', () => {
  it("renders each screen with the Framework's own profile", () => {
    // Without these the Framework draws its default 1-bit 800x480 screen,
    // which is neither device.
    const { payload } = TRMNL_SCENARIOS[0];
    function screen(config: Parameters<typeof trmnlScreenDocument>[2]) {
      return trmnlScreenDocument('full', payload, config).match(
        /<div class="screen ([^"]+)">/,
      )?.[1];
    }
    expect(
      screen({ device: 'og', orientation: 'landscape', palette: '2bit' }),
    ).toBe('screen--ogv2 screen--md screen--2bit');
    expect(
      screen({ device: 'og', orientation: 'portrait', palette: '1bit' }),
    ).toBe('screen--og screen--md screen--1bit screen--portrait');
    expect(
      screen({ device: 'x', orientation: 'landscape', palette: '4bit' }),
    ).toBe('screen--v2 screen--lg screen--density-2x screen--4bit');
    expect(
      screen({
        device: 'og',
        orientation: 'landscape',
        palette: 'color-4bwry',
      }),
    ).toBe('screen--og screen--md screen--color-4bwry');
    expect(
      screen({
        device: 'frame',
        orientation: 'landscape',
        palette: 'color-6a',
      }),
    ).toBe('screen--frame screen--md screen--density-1x screen--color-6a');
  });

  it('swaps the frame for portrait', () => {
    expect(
      trmnlScreenProfile({
        device: 'x',
        orientation: 'portrait',
        palette: '4bit',
      }),
    ).toMatchObject({ width: 1404, height: 1872 });
  });
});

describe('the TRMNL Frame', () => {
  const friday = TRMNL_SCENARIOS.find((s) => s.id === 'friday')!;
  const FRAME = {
    device: 'frame',
    orientation: 'landscape',
    palette: 'color-6a',
  } as const;
  const OPEN =
    /^\s*<style>[\s\S]*?\.screen--frame \.gpp-frame \{[^}]*transform: scale\(1\.8\);[\s\S]*?<\/style>\s*<link [^>]*Archivo[^>]*>\s*<div class="screen screen--lg screen--density-2x gpp-frame m--0 p--0"><div class="view view--(\w+)">/;

  it('draws every layout as a TRMNL X slot scaled up 1.8', () => {
    for (const { id } of TRMNL_LAYOUTS) {
      const html = renderTrmnlMarkup(id, friday.payload, FRAME);
      expect(html.match(OPEN)?.[1]).toBe(id);
      expect(html.trimEnd()).toMatch(/<\/div><\/div>$/);
      // Balanced: the wrapper closes after the title bar, not inside it.
      const opened = html.match(/<div\b/g)!.length;
      expect(html.match(/<\/div>/g)!.length).toBe(opened);
    }
  });

  it('turns the wrapper with the screen, for the lg:portrait: classes', () => {
    const html = renderTrmnlMarkup('full', friday.payload, {
      ...FRAME,
      orientation: 'portrait',
    });
    expect(html).toContain(
      '<div class="screen screen--lg screen--density-2x gpp-frame m--0 p--0 screen--portrait">',
    );
  });

  it('draws its own design in every slot, with the news in it', () => {
    for (const { id } of TRMNL_LAYOUTS) {
      for (const orientation of ['landscape', 'portrait'] as const) {
        const html = renderTrmnlMarkup(id, friday.payload, {
          ...FRAME,
          orientation,
        });
        expect(html).toContain(`<div class="gf gf-${id} gf-`);
        expect(html).toContain(friday.payload.news[0]!.headline);
        expect(html).toContain('GrandPrixPicks.com');
        expect(html).toContain('class="gf-qr"');
        // The X's layout is not drawn as well.
        expect(html).not.toContain('title_bar gpp-bar"');
      }
    }
  });

  it('breaks the big date over two lines, however it is written', () => {
    function big(value: string) {
      return renderTrmnlMarkup(
        'full',
        { ...friday.payload, lead: { label: 'Next', value, weather: null } },
        FRAME,
      )
        .match(/class="gf-value ([^"]*)">([^\n]*?)<\/div>/)!
        .slice(1);
    }
    expect(big('Mon 8 Feb')).toEqual(['gf-n5 gf-l2', 'Mon<br>8 Feb']);
    expect(big('Sat 11:30 AM')).toEqual(['gf-n8 gf-l2', 'Sat<br>11:30 AM']);
    expect(big('24 – 27 Feb')).toEqual(['gf-n5 gf-l2', '24–27<br>Feb']);
    expect(big('Feb 24 – 27')).toEqual(['gf-n5 gf-l2', 'Feb<br>24–27']);
    expect(big('28 Feb – 2 Mar')).toEqual(['gf-n8 gf-l2', '28 Feb –<br>2 Mar']);
  });

  it('keeps testing visible when launches fill the Frame schedule', () => {
    const { payload } = TRMNL_SCENARIOS.find((s) => s.id === 'off-season')!;
    const season = payload.off_season!;
    const launches = Array.from({ length: 11 }, () => season.dates[0]!);
    const agenda = [
      ...launches.map(() => season.agenda[0]!),
      ...season.agenda.slice(season.dates.length),
    ];
    for (const { id } of TRMNL_LAYOUTS) {
      const html = renderTrmnlMarkup(
        id,
        { ...payload, off_season: { ...season, dates: launches, agenda } },
        FRAME,
      );
      expect(html).toContain('class="gf-end">Pre-season testing');
      expect(html.includes('class="gf-car"')).toBe(id === 'full');
      expect(html).not.toContain('class="gf-map"');
    }
  });

  /** Each band's team and the name or date set large in it, in order. */
  function bands(id: string, layout: 'full' | 'quadrant' = 'full') {
    const { payload } = TRMNL_SCENARIOS.find((s) => s.id === id)!;
    const html = renderTrmnlMarkup(layout, payload, FRAME);
    return [
      ...html.matchAll(
        /class="gf-band (?:gf-hero )?gf-t-([\w-]*)[\s\S]*?class="gf-(?:value|who|when)[^"]*">(.*?)<\/div>/g,
      ),
    ].map((match) => `${match[1]} ${match[2]}`);
  }

  it("draws the result in each driver's team colour", () => {
    expect(bands('finished').slice(0, 4)).toEqual([
      'mclaren Norris',
      'mclaren Piastri',
      'ferrari Leclerc',
      'red-bull Verstappen',
    ]);
    expect(bands('finished')).toHaveLength(10);
    expect(bands('finished', 'quadrant')).toHaveLength(4);
  });

  it('puts what is next in yellow above the last session run', () => {
    expect(bands('friday')).toEqual([
      'next Sat<br>11:30',
      ' Sat 15:00',
      ' Sun 14:00',
      'mclaren Piastri',
      'ferrari Leclerc',
      'red-bull Verstappen',
      'mercedes Russell',
      'ferrari Hamilton',
      'mercedes Antonelli',
    ]);
  });

  it('colours every team on the grid', () => {
    for (const team of Object.keys(TEAM_COLORS)) {
      const key = team
        .replace(/ Racing$/, '')
        .toLowerCase()
        .replace(' ', '-');
      expect(renderTrmnlMarkup('full', friday.payload, FRAME)).toContain(
        `.screen--frame.screen--color-6a .gf-t-${key},`,
      );
    }
  });

  it('is the same in either theme, and keeps its font to itself', () => {
    const light = renderTrmnlMarkup('full', friday.payload, FRAME);
    const dark = renderTrmnlMarkup('full', friday.payload, {
      ...FRAME,
      theme: 'dark',
    });
    expect(dark).toBe(light);
    expect(light).toContain('family=Archivo');
    // The font is the Frame's alone: the OG and the X never fetch it.
    expect(renderTrmnlMarkup('full', friday.payload)).not.toContain(
      'family=Archivo',
    );
  });

  it('leaves the OG and the X to the Framework', () => {
    for (const device of ['og', 'x'] as const) {
      const html = renderTrmnlMarkup('full', friday.payload, {
        device,
        orientation: 'landscape',
        palette: device === 'og' ? '2bit' : '4bit',
      });
      expect(html).not.toContain('class="screen');
      // Only the Frame's rules and the preview fallback, both inert off a Frame.
      const rest = withoutFrameFallback(html);
      expect(rest).not.toContain('<style');
      expect(rest).not.toContain('<script');
      for (const rules of html.match(/<style>[\s\S]*?<\/style>/g) ?? []) {
        for (const rule of rules
          .split('\n')
          .filter((line) => line.includes('{'))) {
          // Or this plugin's own classes: a mashup neighbour keeps its look.
          expect(rule.trim()).toMatch(
            /^\.screen--frame|gpp-(accent|bar|hero|list|news|car)/,
          );
        }
      }
    }
  });

  it('builds the Frame wrapper in previews that report another device', () => {
    // TRMNL's previews draw a Frame with the viewer's device in trmnl.device.
    for (const { id } of TRMNL_LAYOUTS) {
      const html = renderTrmnlMarkup(id, friday.payload);
      expect(html).toContain("outer.classList.contains('screen--frame')");
      expect(html).toContain(
        "'screen screen--lg screen--density-2x gpp-frame m--0 p--0'",
      );
    }
  });
});

describe('the schedule in a 12-hour locale', () => {
  it('keeps each time on one line', () => {
    // A breakable "6:30 AM" let the packed time column shrink to "6:30".
    const friday = TRMNL_SCENARIOS.find((s) => s.id === 'friday')!;
    const payload = buildTrmnlPayload({ ...friday.input, locale: 'en-US' });
    const markup = renderTrmnlMarkup('full', payload);
    expect(markup).toMatch(/\d{1,2}:\d{2}&nbsp;[AP]M</);
    expect(markup).not.toMatch(/>\d{1,2}:\d{2} [AP]M</);
  });
});

describe('race morning', () => {
  it("puts headlines under the grid, never the grid's own", () => {
    const { payload } = TRMNL_SCENARIOS.find((s) => s.id === 'race-morning')!;
    const markup = renderTrmnlMarkup('full', payload);
    expect(markup).toContain(payload.grid_news[0]!.headline);
    expect(markup).not.toContain('Starting grid confirmed');
  });
});

describe('the Theme setting', () => {
  const friday = TRMNL_SCENARIOS.find((s) => s.id === 'friday')!;

  it('is light unless dark is chosen', () => {
    for (const { id } of TRMNL_LAYOUTS) {
      const light = withoutFrameFallback(renderTrmnlMarkup(id, friday.payload));
      expect(light).not.toContain('inverse');
      expect(light).not.toContain(' invert');
      expect(light).not.toContain('<script');
      expect(light).toContain('class="bg--black p--0.5');
    }
  });

  it('darkens every layout, its title bar and its weather icons', () => {
    for (const { id } of TRMNL_LAYOUTS) {
      const dark = renderTrmnlMarkup(id, friday.payload, { ...DARK_OG });
      expect(dark).toMatch(/class="inverse bg--canvas layout /);
      expect(dark).toContain('class="title_bar gpp-bar inverse bg--canvas"');
      expect(dark).toContain('class="bg--gray-55 p--0.5');
      expect(dark).not.toContain('class="bg--black p--0.5');
      expect(dark).toMatch(/<img class="image image-dither [^"]* invert"/);
      expect(dark).toContain("view.classList.add('inverse', 'bg--canvas')");
      expect(dark).toContain("screen.classList.add('screen--dark-mode')");
    }
  });

  it('draws the dark logo as a white helmet on its own black square', () => {
    // TRMNL dithers the icon onto white: a white mark alone would vanish.
    function logo(markup: string) {
      const data = markup.match(
        /<div class="title_bar[^"]*">\s*<img [^>]*src="data:image\/svg\+xml;base64,([^"]+)"/,
      )![1];
      return Buffer.from(data, 'base64').toString();
    }
    expect(logo(renderTrmnlMarkup('full', friday.payload))).toContain(
      '<g fill="#000"',
    );
    const dark = logo(
      renderTrmnlMarkup('full', friday.payload, { ...DARK_OG }),
    );
    expect(dark).toContain(
      '<rect x="-10" y="-14" width="120" height="120" fill="#000"/>',
    );
    expect(dark).toContain('<g fill="#fff"');
  });
});

describe('qrCodeSvg', () => {
  it('draws modules at the requested size with no quiet zone', () => {
    // 36 characters at level M fits version 3: 29 modules.
    const svg = qrCodeSvg('https://grandprixpicks.com/t/abc-2026/w', 3, 'm');
    expect(svg).toContain('width="87"');
    expect(svg).toContain('class="qr-code"');
  });
});

describe('the preview dithers images to the palette', () => {
  const ditherPixels = new Function(
    `${DITHER_SOURCE}; return ditherPixels;`,
  )() as (
    px: Uint8ClampedArray,
    w: number,
    h: number,
    inks: number[][],
    gray: boolean,
    diffuse?: boolean,
  ) => Uint8ClampedArray;

  function solid(rgb: number[], count: number) {
    return Uint8ClampedArray.from(
      Array.from({ length: count }, () => [...rgb, 255]).flat(),
    );
  }

  it("prints only the palette's inks", () => {
    const inks = [
      [0, 0, 0],
      [255, 255, 255],
    ];
    const out = ditherPixels(solid([0, 146, 70], 64), 8, 8, inks, true);
    const colours = new Set<string>();
    for (let i = 0; i < out.length; i += 4) {
      colours.add(`${out[i]},${out[i + 1]},${out[i + 2]}`);
    }
    expect([...colours].sort()).toEqual(['0,0,0', '255,255,255']);
  });

  it('keeps a mid gray as a mix of black and white', () => {
    const inks = [
      [0, 0, 0],
      [255, 255, 255],
    ];
    const out = ditherPixels(solid([128, 128, 128], 256), 16, 16, inks, true);
    let white = 0;
    for (let i = 0; i < out.length; i += 4) {
      white += out[i] === 255 ? 1 : 0;
    }
    expect(white / 256).toBeGreaterThan(0.4);
    expect(white / 256).toBeLessThan(0.6);
  });

  it('quantizes unmarked images without diffusion speckle', () => {
    const inks = Array.from({ length: 16 }, (_, i) => {
      const gray = i * 17;
      return [gray, gray, gray];
    });
    const out = ditherPixels(solid([0, 146, 70], 64), 8, 8, inks, true, false);
    const colours = new Set<string>();
    for (let i = 0; i < out.length; i += 4) {
      colours.add(`${out[i]},${out[i + 1]},${out[i + 2]}`);
    }
    expect(colours.size).toBe(1);
  });

  it('runs on every palette but full colour', () => {
    const payload = TRMNL_SCENARIOS[0].payload;
    for (const palette of [
      '1bit',
      '2bit',
      '4bit',
      'color-4bwry',
      'color-7a',
    ] as const) {
      expect(
        trmnlScreenDocument('full', payload, {
          device: 'og',
          orientation: 'landscape',
          palette,
        }),
      ).toContain('ditherScreenImages(');
    }
    expect(
      trmnlScreenDocument('full', payload, {
        device: 'og',
        orientation: 'landscape',
        palette: 'color-full',
      }),
    ).not.toContain('ditherScreenImages(');
  });
});

describe('the Liquid templates', () => {
  const sources = import.meta.glob<string>('../../../../trmnl/src/*.liquid', {
    query: '?raw',
    import: 'default',
    eager: true,
  });

  it('use no bracketed size the Framework does not generate', () => {
    // Bracketed pixel sizes stop at [128px]; a larger one silently does
    // nothing. That squeezed every flag on the X into the OG's width cap.
    for (const [path, text] of Object.entries(sources)) {
      for (const match of text.matchAll(/--(?:[a-z]+-)*\[(\d+)px\]/g)) {
        expect(Number(match[1]), `${match[0]} in ${path}`).toBeLessThanOrEqual(
          128,
        );
      }
    }
  });

  it("stay within the released trmnlp's inline style count", () => {
    // trmnlp 0.13.2 counts these words anywhere in the source, comments and
    // the Frame's <style> block included, and fails the plugin past six.
    const words = [
      'justify-content',
      'padding',
      'margin',
      'background-color',
      'border-radius',
      'text-align',
      'object-fit',
      'font-size',
    ];
    const all = Object.values(sources).join('\n');
    const count = words.reduce(
      (sum, word) => sum + all.split(word).length - 1,
      0,
    );
    expect(count).toBeLessThanOrEqual(6);
  });
});

describe('the preview Framework', () => {
  it('loads the version the plugin pins, not latest', () => {
    expect(TRMNL_FRAMEWORK_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    const friday = TRMNL_SCENARIOS.find((s) => s.id === 'friday')!;
    expect(trmnlScreenDocument('full', friday.payload)).toContain(
      `trmnl.com/css/${TRMNL_FRAMEWORK_VERSION}/plugins.css`,
    );
  });
});

/** Markup without the Frame's rules and preview fallback, which every layout carries. */
function withoutFrameFallback(html: string) {
  return html
    .replace(/<style>[\s\S]*?<\/style>/g, (block) =>
      block.includes('.screen--frame') ? '' : block,
    )
    .replace(/<script>[\s\S]*?<\/script>/g, (block) =>
      block.includes("contains('screen--frame')") ? '' : block,
    );
}
