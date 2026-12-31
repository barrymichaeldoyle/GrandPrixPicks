import { newsTeam } from '@grandprixpicks/shared/newsTeam';
import { useState } from 'react';
import Animated, { FadeIn } from 'react-native-reanimated';
import * as WebBrowser from 'expo-web-browser';
import { Ionicons } from '../ui/Ionicons';
import { newsRunWeekend } from '@grandprixpicks/shared/feedGroups';

import { shortRaceName } from '../../lib/raceNames';
import { colors } from '../../theme/tokens';
import { Pressable, Text, View } from '../../tw';
import { CodePlate } from '../night/CodePlate';
import { NewsArt } from './NewsArt';
import { feedPanel, FeedPanelTitle } from './FeedPanel';
import type { FeedEvent } from './types';
import { formatRelativeTime } from './helpers';
import { LineupChangeCard } from './lineup-change-card';
import { siteUrl } from '../../lib/siteUrl';

const GRID_COLLAPSED_ROWS = 10;

/** How long revealed content takes to fade in. */
const REVEAL_MS = 180;

/**
 * How many stories of a run show before the rest fold away: the same six web's
 * `NewsGroup` and the write-up lead with. A live weekend collects fifteen or
 * more, and in this stream they sit above the scores a player opened the app
 * for.
 */
const LEAD_ITEMS = 6;

/**
 * One news story, however it arrived: a `race_news` feed event for a signed-in
 * player, or a `raceNews.list` item for a guest, who has no feed. The card
 * below draws either.
 */
export type NewsStory = {
  id: string;
  key?: string;
  headline: string;
  body?: string;
  /** When the story was published, for the relative time beside the headline. */
  publishedAt: number;
  sourceName?: string;
  sourceUrl?: string;
  team: string | null;
  startingGrid?: NonNullable<FeedEvent['newsStartingGrid']>;
  /** Set for weekend news; absent for season-wide stories. */
  raceName?: string;
};

function storyFromFeedEvent(event: FeedEvent): NewsStory {
  return {
    id: String(event._id),
    key: event.newsKey,
    headline: event.newsHeadline ?? '',
    body: event.newsBody,
    publishedAt: event.createdAt,
    sourceName: event.newsSourceName,
    sourceUrl: event.newsSourceUrl,
    team: newsTeam(event.newsTeam, event.newsDrivers),
    startingGrid: event.newsStartingGrid,
    raceName: event.raceName,
  };
}

function isPinned(story: NewsStory): boolean {
  return (story.startingGrid?.length ?? 0) > 0;
}

function newsMentionsGridPenalty(story: NewsStory): boolean {
  if ((story.key ?? '').includes('grid-penalty')) {
    return true;
  }
  if (/grid penalty/i.test(story.headline)) {
    return true;
  }
  return (story.startingGrid ?? []).some((entry) =>
    /penalty/i.test(entry.note ?? ''),
  );
}

/**
 * A pit lane start is not a grid slot: the driver lines up behind every car
 * that qualified, and `position` only exists on the row because the schema
 * numbers the field 1..N with no gaps. Matches web's `StartingGridTable`.
 */
function isPitLaneStart(note?: string): boolean {
  return /pit lane/i.test(note ?? '');
}

function openScoringPolicy() {
  void WebBrowser.openBrowserAsync(siteUrl('/results-policy#sessions-heading'));
}

function ScoringPolicyNote() {
  return (
    <View className="flex-row flex-wrap items-baseline gap-x-1">
      <Text className="text-muted text-[14px]">
        Grid penalties don’t change qualifying results.
      </Text>
      <Pressable
        accessibilityRole="link"
        hitSlop={6}
        onPress={openScoringPolicy}
      >
        <Text className="text-muted text-[14px] font-bold underline">
          How scoring works
        </Text>
      </Pressable>
    </View>
  );
}

/**
 * Content a tap has just revealed: it fades in rather than appearing at full
 * strength in one frame. Mount it only for that tap. Entering animations also
 * run on first mount, and the feed mounts rows as they scroll into view, so a
 * story that renders open must not use it.
 */
function Reveal({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Animated.View entering={FadeIn.duration(REVEAL_MS)}>
      <View className={className}>{children}</View>
    </Animated.View>
  );
}

/** A story part that shows once opened: revealed if the reader opened it. */
function Opened({
  children,
  className,
  foldable,
}: {
  children: React.ReactNode;
  className?: string;
  foldable: boolean;
}) {
  return foldable ? (
    <Reveal className={className}>{children}</Reveal>
  ) : (
    <View className={className}>{children}</View>
  );
}

function gridRow(entry: NonNullable<FeedEvent['newsStartingGrid']>[number]) {
  const pitLane = isPitLaneStart(entry.note);
  return (
    <View className="flex-row items-center gap-2.5 py-[3px]" key={entry.code}>
      <Text
        className={`w-7 text-right text-[17px] font-black ${pitLane ? 'text-warning' : 'text-foreground'}`}
        maxFontSizeMultiplier={1.2}
        numberOfLines={1}
      >
        {pitLane ? 'PL' : entry.position}
      </Text>
      <CodePlate code={entry.code} size="sm" team={entry.team} />
      <Text
        className="text-foreground min-w-0 flex-1 text-[15px]"
        numberOfLines={1}
      >
        {entry.displayName}
      </Text>
      {entry.note ? (
        <Text
          className={`shrink-0 text-[13px] ${pitLane ? 'font-bold text-warning' : 'text-muted'}`}
        >
          {entry.note}
        </Text>
      ) : null}
    </View>
  );
}

function StartingGrid({
  entries,
}: {
  entries: NonNullable<FeedEvent['newsStartingGrid']>;
}) {
  const [expanded, setExpanded] = useState(false);
  const collapsible = entries.length > GRID_COLLAPSED_ROWS;
  const top = collapsible ? entries.slice(0, GRID_COLLAPSED_ROWS) : entries;
  const rest = collapsible ? entries.slice(GRID_COLLAPSED_ROWS) : [];

  return (
    <View className="mt-1">
      {top.map(gridRow)}
      {expanded ? <Reveal>{rest.map(gridRow)}</Reveal> : null}
      {collapsible ? (
        <Pressable
          accessibilityRole="button"
          className="mt-1 min-h-[44px] justify-center self-start"
          onPress={() => setExpanded((open) => !open)}
        >
          <Text className="text-[15px] font-black text-accent">
            {expanded
              ? 'Show the top of the grid'
              : `Show all ${entries.length} places`}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function RaceNewsCard({
  story,
  grouped = false,
  foldable = false,
  bare = false,
}: {
  story: NewsStory;
  grouped?: boolean;
  /** On the page itself, which has its own margins, not in a panel. */
  bare?: boolean;
  /**
   * Whether the story folds to its headline until tapped, as web's
   * `RaceNewsItem` does one column wide. A full story is a third of a phone
   * screen, and a weekend's run of them sat between a player and the scored
   * session they came for. Never a grid card: the grid is the story.
   */
  foldable?: boolean;
}) {
  const [open, setOpen] = useState(!foldable);
  const hasGrid = (story.startingGrid?.length ?? 0) > 0;
  const lead = (
    <>
      <NewsArt headline={story.headline} />
      <View className="min-w-0 flex-1 gap-1">
        <Text className="text-foreground text-[17px] leading-[21px] font-black">
          {story.headline}
        </Text>
        <Text className="text-muted text-[14px] leading-[18px]">
          {[story.sourceName, formatRelativeTime(story.publishedAt)]
            .filter(Boolean)
            .join(', ')}
        </Text>
      </View>
    </>
  );
  const penalty = !grouped && newsMentionsGridPenalty(story);

  return (
    /* No `flex-1`: it is `flexBasis: 0` in a column sized by its content,
       and Yoga could lay the story out at zero height. It showed as every
       headline in a run vanishing for a frame when one of them opened. */
    <View className={`gap-2.5 ${bare ? 'py-3.5' : 'px-3 py-3'}`}>
      {foldable ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          className="flex-row items-start gap-3"
          onPress={() => setOpen((current) => !current)}
        >
          {lead}
          <Ionicons
            color={colors.textMuted}
            name={open ? 'chevron-up' : 'chevron-down'}
            size={18}
            style={{ marginTop: 2 }}
          />
        </Pressable>
      ) : (
        <View className="flex-row items-start gap-3">{lead}</View>
      )}
      {open && (story.body || story.sourceUrl) ? (
        <Opened className="gap-1" foldable={foldable}>
          {story.body ? (
            <Text className="text-foreground text-[16px] leading-[23px]">
              {story.body}
            </Text>
          ) : null}
          {story.sourceUrl && story.sourceName ? (
            <Pressable
              accessibilityRole="link"
              className="min-h-[44px] flex-row items-center gap-1.5 self-start"
              onPress={() => {
                void WebBrowser.openBrowserAsync(story.sourceUrl!);
              }}
            >
              <Text className="text-[15px] font-black text-accent">
                Read on {story.sourceName}
              </Text>
              <Ionicons color={colors.accent} name="open-outline" size={15} />
            </Pressable>
          ) : null}
        </Opened>
      ) : null}
      {hasGrid ? <StartingGrid entries={story.startingGrid!} /> : null}
      {open && penalty ? <ScoringPolicyNote /> : null}
    </View>
  );
}

/**
 * Consecutive weekend-news cards as one block. The eyebrow, race name and
 * scoring note belong to the run and are said once; each card keeps the story
 * that actually differs. Grouping is by adjacency, not by race — see
 * `groupFeedEvents`.
 *
 * One panel (`FeedPanel`), as every block of the feed is.
 */
export function NewsGroupCard({ events }: { events: FeedEvent[] }) {
  if (events.length === 0) {
    return null;
  }
  const weekend = newsRunWeekend(events);
  return (
    <NewsRun
      entries={events.map((event) => ({
        id: String(event._id),
        story:
          event.type === 'lineup_change' ? null : storyFromFeedEvent(event),
        render: (foldable) =>
          event.type === 'lineup_change' ? (
            <LineupChangeCard event={event} grouped />
          ) : (
            <RaceNewsCard
              foldable={foldable}
              grouped
              story={storyFromFeedEvent(event)}
            />
          ),
      }))}
      raceName={weekend?.raceName}
      raceSlug={weekend?.raceSlug}
    />
  );
}

/**
 * A run of stories as one block: header, the first six, the rest behind a
 * fold, and the scoring note once if any of them is a grid penalty. The feed
 * hands it events; the guest home hands it `raceNews.list` items.
 */
export type NewsRunEntry = {
  id: string;
  /** Null for a lineup change, which has no story shape of its own. */
  story: NewsStory | null;
  render: (foldable: boolean) => React.ReactNode;
};

export function NewsRun({
  entries,
  raceName,
  raceSlug,
  bare = false,
  heading,
}: {
  entries: NewsRunEntry[];
  /** Open rows on the page instead of a panel, under the page's own heading. */
  bare?: boolean;
  heading?: React.ReactNode;
  raceName?: string;
  raceSlug?: string;
}) {
  const [showEarlier, setShowEarlier] = useState(false);
  if (entries.length === 0) {
    return null;
  }
  function pinned(entry: NewsRunEntry) {
    return entry.story !== null && isPinned(entry.story);
  }
  // A grid stays open and out of the fold: it is a table, not a story with a
  // headline to stand in for it.
  const lead = entries.filter(
    (entry, index) => index < LEAD_ITEMS || pinned(entry),
  );
  const earlier = entries.filter((entry) => !lead.includes(entry));

  function cards(items: NewsRunEntry[]) {
    return items.map((entry) => (
      <View
        className={
          bare && entry.id === items[0]?.id && items === lead
            ? ''
            : `border-t-[3px] ${bare ? 'border-edge' : 'border-ink'}`
        }
        key={entry.id}
      >
        {entry.render(entries.length > 1 && !pinned(entry))}
      </View>
    ));
  }
  const hasGridPenalty = entries.some(
    (entry) => entry.story !== null && newsMentionsGridPenalty(entry.story),
  );

  return (
    <View className={bare ? '' : feedPanel}>
      {heading ?? (
        <FeedPanelTitle
          note={raceName ? shortRaceName(raceName) : undefined}
          raceSlug={raceSlug}
          title="News"
        />
      )}
      {cards(lead)}
      {earlier.length > 0 ? (
        <>
          {showEarlier ? <Reveal>{cards(earlier)}</Reveal> : null}
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: showEarlier }}
            className={`min-h-[52px] items-center justify-center border-t-[3px] px-3 active:bg-row-hover ${bare ? 'border-edge' : 'border-ink'}`}
            onPress={() => setShowEarlier((current) => !current)}
          >
            <Text className="text-foreground text-[16px] font-black">
              {showEarlier ? 'Show fewer' : `${earlier.length} more`}
            </Text>
          </Pressable>
        </>
      ) : null}
      {hasGridPenalty ? (
        <View
          className={`border-t-[3px] py-3 ${bare ? 'border-edge' : 'border-ink px-3'}`}
        >
          <ScoringPolicyNote />
        </View>
      ) : null}
    </View>
  );
}
