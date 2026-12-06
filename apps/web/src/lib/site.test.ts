import { describe, expect, it } from 'vitest';

import {
  CURRENT_SEASON,
  canonicalMeta,
  defaultOgImage,
  noIndexMeta,
  siteConfig,
} from './site';

describe('site config', () => {
  it('builds canonical metadata from route path', () => {
    const result = canonicalMeta('/support');
    expect(result).toEqual({
      meta: [
        { property: 'og:url', content: `${siteConfig.url}/support` },
        { name: 'twitter:url', content: `${siteConfig.url}/support` },
      ],
      links: [{ rel: 'canonical', href: `${siteConfig.url}/support` }],
    });
  });

  it('exports a default og image URL', () => {
    expect(defaultOgImage).toContain('/og-default.png?v=');
  });

  it('keeps product social destinations in shared configuration', () => {
    expect(siteConfig.social).toMatchObject({
      x: { handle: '@GrandPrixPicks' },
      reddit: {
        name: 'r/GPPicks',
        url: 'https://www.reddit.com/r/GPPicks/',
      },
    });
  });

  it('uses the shared current season in site metadata', () => {
    expect(siteConfig.description).toContain(String(CURRENT_SEASON));
  });

  it('exports noindex metadata for gated pages', () => {
    expect(noIndexMeta()).toEqual([
      { name: 'robots', content: 'noindex, follow' },
    ]);
  });
});
