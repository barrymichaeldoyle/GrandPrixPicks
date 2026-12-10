import { describe, expect, it, vi } from 'vitest';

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
    expect(renderTrmnlMarkup('full', payload)).toContain(
      'id="gpp-lap-full-race"',
    );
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

        // Every layout carries the lead, or between rounds the coming rounds,
        // or in the off-season the next season's round 1.
        const { lead, off_season, between_rounds } = scenario.payload;
        expect(html).toContain(
          between_rounds
            ? 'Coming up'
            : (lead?.value ?? off_season?.race?.name ?? 'No race scheduled.'),
        );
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

  it('places one QR in the full-screen race header beside two lines of text', () => {
    const friday = TRMNL_SCENARIOS.find((s) => s.id === 'friday')!;
    const full = renderTrmnlMarkup('full', friday.payload);
    // One line in landscape; in portrait the separator goes and the round
    // and dates drop below the circuit.
    expect(full).toContain(
      'Autodromo Nazionale Monza<span class="portrait:hidden">&nbsp;·&nbsp;</span>',
    );
    expect(full).toContain('>Round 16 · ');
    expect(full).toContain(
      'title--large portrait:title--small lg:text--xxxlarge',
    );
    expect(full).toContain(
      'label--base portrait:label--small lg:label--xlarge',
    );
    expect(full.indexOf('class="qr-code w--[56px]')).toBeLessThan(
      full.indexOf('data-clamp="2"'),
    );
    for (const scenario of TRMNL_SCENARIOS.filter((s) => s.payload.has_race)) {
      expect(
        renderTrmnlMarkup('full', scenario.payload).match(/class="qr-code/g),
        scenario.id,
      ).toHaveLength(1);
    }
  });

  it('draws the off-season from the weekend screen parts', () => {
    const offSeason = TRMNL_SCENARIOS.find((s) => s.id === 'off-season')!;
    const full = renderTrmnlMarkup('full', offSeason.payload);
    expect(full).toContain('Bahrain Grand Prix');
    expect(full).toContain('Bahrain International Circuit');
    expect(full).toContain('/flags/bh.svg');
    expect(full).toContain('2027 pre-season testing');
    expect(full).toContain('24 – 27 Feb');
    expect(full).toContain('schedule-checker');
    const lap = offSeason.payload.off_season!.lap!;
    expect(full).toContain(`<path d="${lap.d}"`);
    // The map: sectors 1 and 2 cut into the track (3 is the solid ink), and
    // on the full screen the numbered corners. Every map on a page has its
    // own mask.
    for (const sector of lap.sectors!.slice(0, 2)) {
      expect(full).toContain(`<path d="${sector}"`);
    }
    expect(full).toContain('mask="url(#gpp-lap-full)"');
    expect(full).toContain('>01</text>');
    expect(full).toContain(`>${lap.corners.at(-1)!.n}</text>`);
    expect(full).toContain('Pre-season testing dates confirmed');
    // The season just run is over: no tables, no champion.
    expect(full).not.toContain('<table');
    expect(full).not.toContain('Make your season picks');
    expect(offSeason.payload.off_season?.url).toBe(
      'https://grandprixpicks.com/t/off',
    );
    for (const layout of TRMNL_LAYOUTS) {
      const html = renderTrmnlMarkup(layout.id, offSeason.payload);
      expect(html, layout.id).toContain('2027 pre-season testing');
      expect(html, layout.id).toContain('Bahrain Grand Prix');
    }
  });

  it("fills a thin news day's column with the circuit map", () => {
    const buildUp = TRMNL_SCENARIOS.find((s) => s.id === 'build-up')!;
    expect(buildUp.payload.news.length).toBeLessThan(4);
    const full = renderTrmnlMarkup('full', buildUp.payload);
    expect(full).toContain(`<path d="${buildUp.payload.race!.lap!.d}"`);
    expect(full).toContain('mask="url(#gpp-lap-full-race)"');
    // A full news day keeps the column for headlines.
    const busy = {
      ...buildUp.payload,
      news: Array.from({ length: 6 }, (_, i) => ({
        ...buildUp.payload.news[0]!,
        headline: `Story ${i}`,
      })),
    };
    expect(renderTrmnlMarkup('full', busy)).not.toContain('gpp-lap-full-race');
  });

  it('asks for season picks while they are open', () => {
    const picks = TRMNL_SCENARIOS.find((s) => s.id === 'season-picks')!;
    for (const layout of TRMNL_LAYOUTS) {
      const html = renderTrmnlMarkup(layout.id, picks.payload);
      expect(html, layout.id).toContain('Make your season picks');
      expect(html, layout.id).toContain(
        'Predict the 2027 championship before 24&nbsp;Feb',
      );
      // One code, beside the call it answers, not in the header.
      expect(html.match(/class="qr-code/g), layout.id).toHaveLength(1);
      expect(html.indexOf('class="qr-code'), layout.id).toBeGreaterThan(
        html.indexOf('2027 pre-season testing'),
      );
      expect(html.indexOf('class="qr-code'), layout.id).toBeLessThan(
        html.indexOf('Make your season picks'),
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

  it('says there is no news, or shows the sessions where it has room', () => {
    const buildUp = TRMNL_SCENARIOS.find((s) => s.id === 'build-up')!;
    const empty = {
      ...buildUp.payload,
      ...sampleNewsVariant(buildUp.input, 0),
    };
    const full = renderTrmnlMarkup('full', empty);
    expect(full).toContain('id="gpp-lap-full-race"');
    expect(full).toContain('class="qr-code w--[56px]');
    const halfVertical = renderTrmnlMarkup('half_vertical', empty);
    expect(halfVertical).not.toContain('No news yet.');
    expect(halfVertical).toContain('class="qr-code"');
    // Half, top or bottom has no timeline of its own, so it shows that.
    const half = renderTrmnlMarkup('half_horizontal', empty);
    expect(half).not.toContain('No news yet.');
    expect(half).toContain('FP1');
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
    expect(full).toContain(`>${empty.standings!.drivers.at(-1)!.code}<`);
    expect(full).not.toContain('No news yet.');
    // Only the full screen has a news column to fill.
    expect(renderTrmnlMarkup('half_vertical', empty)).not.toContain(
      "Drivers' Championship",
    );
  });

  it('passes twenty headline candidates to large-screen overflow layouts', () => {
    const buildUp = TRMNL_SCENARIOS.find((s) => s.id === 'build-up')!;
    const variant = sampleNewsVariant(buildUp.input, 20);
    expect(variant.news).toHaveLength(20);
    expect(variant.focus).toBe('news');
    const full = renderTrmnlMarkup('full', { ...buildUp.payload, ...variant });
    expect(full.match(/data-clamp="2"/g)).toHaveLength(28);
    expect(full.match(/class="divider divider--h"/g)).toHaveLength(25);
    expect(full).toContain('class="grow lg:hidden"');
    expect(full).toContain('class="grow hidden lg:block lg:portrait:hidden"');
    expect(full).toContain('h--full flex--left flex--center-y');
    expect(full).toContain('FP1');
    expect(full).toContain('Race');
    const halfHorizontal = renderTrmnlMarkup('half_horizontal', {
      ...buildUp.payload,
      ...variant,
    });
    // One headline on the landscape OG, up to
    // ten elsewhere, filling the height under the schedule.
    expect(halfHorizontal.match(/data-clamp="2"/g)).toHaveLength(11);
    expect(halfHorizontal.match(/class="divider divider--h"/g)).toHaveLength(9);
    expect(halfHorizontal).toContain('FP1');
    expect(halfHorizontal).toContain('Race');
    const halfVertical = renderTrmnlMarkup('half_vertical', {
      ...buildUp.payload,
      ...variant,
    });
    // One headline on the landscape OG; six on the portrait OG, eight on the
    // landscape X and fourteen on the portrait X fill the height under the
    // schedule.
    expect(halfVertical.match(/data-clamp="2"/g)).toHaveLength(29);
    expect(halfVertical.match(/class="divider divider--h"/g)).toHaveLength(25);
    expect(halfVertical).toContain('Race');
    expect(halfVertical).toContain('Quali');
  });

  it('offers headlines to the quarter layout overflow manager', () => {
    const buildUp = TRMNL_SCENARIOS.find((s) => s.id === 'build-up')!;
    const variant = sampleNewsVariant(buildUp.input, 20);
    const quadrant = renderTrmnlMarkup('quadrant', {
      ...buildUp.payload,
      ...variant,
    });
    // One headline on the landscape OG, up to eight in portrait and six on
    // the landscape X and Frame, each list filling the height under the lead.
    expect(quadrant.match(/data-clamp="2"/g)).toHaveLength(15);
    expect(quadrant.match(/class="divider divider--h"/g)).toHaveLength(12);
    expect(quadrant).toContain('flex--col flex--stretch-x gap--auto');
    expect(quadrant).toContain(buildUp.payload.lead!.value);
    expect(quadrant.indexOf(buildUp.payload.lead!.value)).toBeLessThan(
      quadrant.indexOf(variant.news[0]!.headline),
    );
  });

  it('fills a thin news day with the circuit map', () => {
    const buildUp = TRMNL_SCENARIOS.find((s) => s.id === 'build-up')!;
    function render(count: 1 | 20) {
      return renderTrmnlMarkup('quadrant', {
        ...buildUp.payload,
        ...sampleNewsVariant(buildUp.input, count),
      });
    }
    expect(buildUp.payload.race?.lap).toBeTruthy();
    expect(render(1)).toContain('id="gpp-lap-quadrant"');
    expect(render(1)).toContain('id="gpp-lap-quadrant-portrait"');
    expect(render(20)).not.toContain('id="gpp-lap-quadrant"');
    expect(render(20)).not.toContain('id="gpp-lap-quadrant-portrait"');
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

  it('shows the whole classification, news and next race once the race is in', () => {
    const finished = TRMNL_SCENARIOS.find((s) => s.id === 'finished')!;
    const full = renderTrmnlMarkup('full', finished.payload);
    const rows = finished.payload.result!.rows;
    expect(full).toContain(`>${rows.at(-1)!.code}<`);
    expect(full).toContain('>P1<');
    expect(full).toContain('>DNF<');
    expect(full).toContain('>1:17:32.207<');
    expect(full).toContain('>+2.873<');
    // A no-break space: a plain one let the gap cell wrap to "+1" over "lap".
    expect(full).toContain('>+1&nbsp;lap<');
    expect(full).toContain('Next race');
    expect(full).toContain(finished.payload.next_race!.name);
    // The weekend is over: no timeline.
    expect(full).not.toContain('>Next<');
  });

  it('marks the next session on the timeline', () => {
    const friday = TRMNL_SCENARIOS.find((s) => s.id === 'friday')!;
    expect(renderTrmnlMarkup('full', friday.payload)).toContain('>Next<');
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
    /^\s*<style>[\s\S]*?\.screen--frame \.gpp-frame \{[^}]*transform: scale\(1\.8\);[\s\S]*?<\/style>\s*<div class="screen screen--lg screen--density-2x gpp-frame m--0 p--0"><div class="view view--(\w+)">/;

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

  it('draws the full screen as one column when turned', () => {
    const portrait = { ...FRAME, orientation: 'portrait' } as const;
    for (const scenario of TRMNL_SCENARIOS) {
      const html = renderTrmnlMarkup('full', scenario.payload, portrait);
      expect(html, scenario.id).toContain('lg:text--xxlarge');
      expect(html, scenario.id).not.toContain('col--span');
      expect(html.match(/<\/div>/g)!.length, scenario.id).toBe(
        html.match(/<div\b/g)!.length,
      );
    }
    expect(renderTrmnlMarkup('full', friday.payload, FRAME)).not.toContain(
      'lg:text--xxlarge',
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
          expect(rule.trim()).toMatch(/^\.screen--frame/);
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
    expect(markup).toMatch(/>\d{1,2}:\d{2}&nbsp;[AP]M</);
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

  it('shortens the timeline on the portrait X, so all 22 grid places fit', () => {
    const { payload } = TRMNL_SCENARIOS.find((s) => s.id === 'race-morning')!;
    expect(renderTrmnlMarkup('full', payload)).toContain(
      '<div class="hidden lg:portrait:block">',
    );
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
      expect(dark).toContain('class="title_bar inverse bg--canvas"');
      expect(dark).toContain('class="bg--gray-55 p--0.5');
      expect(dark).not.toContain('class="bg--black p--0.5');
      expect(dark).toMatch(/<img class="image image-dither [^"]* invert"/);
      expect(dark).toContain("view.classList.add('inverse', 'bg--canvas')");
      expect(dark).toContain("screen.classList.add('screen--dark-mode')");
    }
  });

  it('draws the dark logo as white bars on its own black square', () => {
    // TRMNL dithers the icon onto white: white bars alone would vanish.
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
    expect(dark).toContain('<rect width="32" height="32" fill="#000"/>');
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
