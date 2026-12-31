import { setStaticContentCacheHeaders } from '@/lib/publicPageCacheHeaders';
import { createFileRoute, Link, notFound } from '@tanstack/react-router';

import { InAppBackLink } from '@/components/InAppBackLink';
import { QuestionList } from '@/components/reading/QuestionList';
import {
  READING_HEADING,
  READING_LINK,
} from '@/components/reading/readingClasses';
import { ReadingSurface } from '@/components/reading/ReadingSurface';
import { F1StorePageLink } from '@/components/race-writeups/RaceWriteupStoreLink';
import { getGuide } from '@/lib/guides';
import { getGuideMeta, listGuideMeta } from '@/lib/guideMeta';
import {
  breadcrumbSchema,
  guideOgImageUrl,
  organizationSchema,
  pageMeta,
  siteConfig,
} from '@/lib/site';
import { PicksCallToAction } from '@/components/PicksCallToAction/PicksCallToAction';

export const Route = createFileRoute('/guides/$guideSlug')({
  loader: async ({ params }) => {
    await setStaticContentCacheHeaders();
    // Front matter only. `head` needs the title, description and FAQ schema;
    // pulling the writing here would put every guide in the client entry,
    // because `loader` is not part of the split chunk `component` gets.
    const guide = getGuideMeta(params.guideSlug);
    if (!guide) {
      throw notFound();
    }
    return { guide };
  },
  component: GuidePage,
  head: ({ loaderData, params }) => {
    const guide = loaderData?.guide;
    if (!guide) {
      return pageMeta({
        title: 'Guide | Grand Prix Picks',
        description: 'Formula 1 guides from Grand Prix Picks.',
        path: `/guides/${params.guideSlug}`,
      });
    }
    return {
      ...pageMeta({
        title: guide.metaTitle,
        description: guide.metaDescription,
        path: `/guides/${guide.slug}`,
        image: guideOgImageUrl(guide.slug),
        imageAlt: guide.title,
      }),
      scripts: [
        {
          type: 'application/ld+json',
          children: JSON.stringify({
            '@context': 'https://schema.org',
            '@graph': [
              {
                '@type': 'Article',
                '@id': `${siteConfig.url}/guides/${guide.slug}#article`,
                headline: guide.title,
                description: guide.metaDescription,
                inLanguage: 'en',
                datePublished: guide.publishedAt,
                // Falls back to the publication date rather than to today:
                // an unrevised guide was not modified, and saying otherwise
                // is a freshness claim we would be making up.
                dateModified: guide.updatedAt ?? guide.publishedAt,
                image: guideOgImageUrl(guide.slug),
                author: {
                  '@type': 'Person',
                  name: siteConfig.author.name,
                  url: siteConfig.author.url,
                },
                // By reference, so the logo and profiles live in one place.
                publisher: { '@id': `${siteConfig.url}/#organization` },
                mainEntityOfPage: `${siteConfig.url}/guides/${guide.slug}`,
              },
              organizationSchema(),
              breadcrumbSchema(`/guides/${guide.slug}`, [
                { name: guide.title, path: `/guides/${guide.slug}` },
              ]),
              // Only when the guide actually renders these questions on the
              // page. FAQ markup that does not match visible content is a
              // structured-data violation, not a shortcut.
              ...(guide.faqs && guide.faqs.length > 0
                ? [
                    {
                      '@type': 'FAQPage',
                      '@id': `${siteConfig.url}/guides/${guide.slug}#faq`,
                      mainEntity: guide.faqs.map((faq) => ({
                        '@type': 'Question',
                        name: faq.question,
                        acceptedAnswer: {
                          '@type': 'Answer',
                          text: faq.answer,
                        },
                      })),
                    },
                  ]
                : []),
            ],
          }),
        },
      ],
    };
  },
});

function GuidePage() {
  const { guide: meta } = Route.useLoaderData();
  // The writing, imported here rather than in the loader so it rides the
  // component's own chunk. Unreachable when null: the loader already threw.
  const guide = getGuide(meta.slug);
  const others = listGuideMeta().filter((entry) => entry.slug !== meta.slug);

  if (!guide) {
    return null;
  }

  return (
    <div className="min-h-screen">
      <div className="mx-auto w-full max-w-3xl px-4 pt-5">
        <InAppBackLink
          fallbackHref="/"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-text-soft hover:text-text"
        >
          Back
        </InAppBackLink>
      </div>

      <article>
        <header className="mx-auto w-full max-w-3xl px-4 pt-4 pb-8 sm:pt-8 sm:pb-12">
          <h1 className="night-title">{guide.title}</h1>
          <p className="gpp-reading-copy-lg mt-4 text-text">{guide.summary}</p>
          {/* Both dates when there are two. Showing only the revision date
              hides how long the guide has stood; showing only the original
              makes a piece revised this week read as months stale. */}
          <p className="mt-4 text-sm text-text-soft">
            By {siteConfig.author.name} · Published{' '}
            <GuideDate value={guide.publishedAt} />
            {guide.updatedAt ? (
              <>
                {' '}
                · Updated <GuideDate value={guide.updatedAt} />
              </>
            ) : null}
          </p>
          {guide.status && (
            <p className="gpp-reading-copy night-panel mt-6 px-4 py-3 text-text">
              {guide.status}
            </p>
          )}
        </header>

        <ReadingSurface>
          {guide.hero && (
            <figure className="mb-10">
              <img
                src={guide.hero.src}
                alt={guide.hero.alt}
                width={guide.hero.width}
                height={guide.hero.height}
                fetchPriority="high"
                className="h-auto w-full rounded-2xl border-4 border-ink"
              />
              <figcaption className="mt-3 text-sm text-rd-soft">
                {guide.hero.caption} Photo:{' '}
                <a
                  href={guide.hero.sourceUrl}
                  className="underline underline-offset-4 hover:text-rd-head"
                >
                  {guide.hero.credit}
                </a>
                ,{' '}
                <a
                  href={guide.hero.licenseUrl}
                  className="underline underline-offset-4 hover:text-rd-head"
                >
                  {guide.hero.license}
                </a>
                . Resized.
              </figcaption>
            </figure>
          )}

          {guide.sections.map((section) => (
            <section
              key={section.heading}
              className={
                section.card
                  ? 'mt-8 border-t border-rd-rule pt-8'
                  : // Spacing, no rule. A line between every section turned a
                    // six-section guide into six horizontal rules, which reads
                    // as a form rather than an article. The only rule left on
                    // the page is the one below the writing, where the
                    // appendices start.
                    'mt-12 first:mt-0'
              }
            >
              {/* Portrait beside the name, not above it: these panels sit in
                  a run of five, and a full-width photo in each one turns a
                  shortlist into five hero images. Square crop because the
                  source photographs are every shape from 3:4 to 16:9, and a
                  row of ragged heights reads as broken rather than varied. */}
              {section.image ? (
                <figure className="float-right mb-2 ml-4 w-20 sm:w-24">
                  <img
                    src={section.image.src}
                    alt={section.image.alt}
                    width={section.image.width}
                    height={section.image.height}
                    loading="lazy"
                    decoding="async"
                    className="aspect-square w-full rounded-lg border-3 border-ink object-cover"
                    style={
                      section.image.focus
                        ? { objectPosition: section.image.focus }
                        : undefined
                    }
                  />
                  <figcaption className="mt-1 text-xs leading-tight text-rd-soft">
                    <a
                      href={section.image.sourceUrl}
                      className="underline underline-offset-2 hover:text-rd-head"
                    >
                      {section.image.credit}
                    </a>
                    ,{' '}
                    <a
                      href={section.image.licenseUrl}
                      className="underline underline-offset-2 hover:text-rd-head"
                    >
                      {section.image.license}
                    </a>
                  </figcaption>
                </figure>
              ) : null}
              <h2 className={READING_HEADING}>{section.heading}</h2>
              {section.paragraphs.map((paragraph) => (
                <p
                  key={paragraph.slice(0, 48)}
                  className="gpp-reading-copy mt-4 sm:text-lg sm:leading-8"
                >
                  {paragraph}
                </p>
              ))}
              {section.sources && (
                <ul className="mt-4 space-y-2 text-sm text-rd-soft">
                  {section.sources.map((source) => (
                    <li key={source.url}>
                      <a
                        href={source.url}
                        className="underline underline-offset-4 hover:text-rd-head"
                      >
                        {source.label}
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {/* Scrolls in its own container rather than widening the page:
                  four columns do not fit a phone, and a body that scrolls
                  sideways breaks every other section too. */}
              {section.table && (
                <div className="mt-6 overflow-x-auto">
                  <table className="w-full min-w-[34rem] text-left">
                    <thead>
                      <tr className="border-b-3 border-rd-head">
                        {section.table.columns.map((column) => (
                          <th
                            key={column}
                            scope="col"
                            className="py-3 pr-6 text-sm font-bold text-rd-soft"
                          >
                            {column}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {section.table.rows.map((row) => (
                        <tr
                          key={row[0]}
                          className="border-b border-rd-rule align-top"
                        >
                          {row.map((cell, index) =>
                            index === 0 ? (
                              <th
                                key={section.table?.columns[index]}
                                scope="row"
                                className="py-3 pr-6 text-left font-black text-rd-head"
                              >
                                {cell}
                              </th>
                            ) : (
                              <td
                                key={section.table?.columns[index]}
                                className="gpp-reading-copy py-3 pr-6"
                              >
                                {cell}
                              </td>
                            ),
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {section.list && (
                <dl className="mt-6 space-y-5">
                  {section.list.map((item) => (
                    <div
                      key={item.term}
                      className="grid gap-1 sm:grid-cols-[11rem_1fr] sm:gap-6"
                    >
                      <dt className="font-bold text-rd-head">{item.term}</dt>
                      <dd className="gpp-reading-copy">{item.detail}</dd>
                    </div>
                  ))}
                </dl>
              )}
              {section.storeLink ? (
                <F1StorePageLink {...section.storeLink} />
              ) : null}
            </section>
          ))}
          {guide.faqs && guide.faqs.length > 0 ? (
            <QuestionList
              id="guide-questions"
              heading="Common questions"
              items={guide.faqs}
              className="mt-14"
            />
          ) : null}
          {/* Named landmark: a screen reader lists it by its heading. */}
          {guide.liveLinks && guide.liveLinks.length > 0 ? (
            <aside
              aria-labelledby="guide-live-links"
              className="mt-14 border-t border-rd-rule pt-10"
            >
              <h2 id="guide-live-links" className={READING_HEADING}>
                On the site
              </h2>
              <ul className="mt-5 space-y-4">
                {guide.liveLinks.map((link) => (
                  <li key={link.to}>
                    <Link to={link.to} className={READING_LINK}>
                      {link.label}
                    </Link>
                    <p className="gpp-reading-copy mt-1">{link.detail}</p>
                  </li>
                ))}
              </ul>
            </aside>
          ) : null}
        </ReadingSurface>
      </article>

      <div className="mx-auto max-w-3xl px-4 py-12">
        <PicksCallToAction placement="guide" />
        {others.length > 0 ? (
          <aside aria-labelledby="guide-keep-reading" className="mt-14">
            <h2
              id="guide-keep-reading"
              className="text-center text-xl font-black text-text"
            >
              Keep reading
            </h2>
            <ul className="mt-4 space-y-2">
              {others.map((entry) => (
                <li key={entry.slug}>
                  <Link
                    to="/guides/$guideSlug"
                    params={{ guideSlug: entry.slug }}
                    className="night-row flex items-center px-4 py-3 font-bold text-text"
                  >
                    {entry.title}
                  </Link>
                </li>
              ))}
            </ul>
          </aside>
        ) : null}
      </div>
    </div>
  );
}

/** A guide's date, rendered the same way wherever it appears in the header. */
function GuideDate({ value }: { value: string }) {
  return (
    <time dateTime={value}>
      {new Date(`${value}T12:00:00Z`).toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      })}
    </time>
  );
}
