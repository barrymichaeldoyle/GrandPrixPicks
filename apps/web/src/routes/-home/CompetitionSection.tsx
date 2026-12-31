import { Link } from '@tanstack/react-router';
import { hasProfile } from '@grandprixpicks/shared/displayName';
import { ArrowRight } from 'lucide-react';

import { Button } from '@/components/Button/Button';
import { Flag } from '@/components/Flag';
import { Track } from '@/components/night/Track';
import { TrackLane } from '@/components/night/TrackLane';
import { trackFloor, trackProgress } from '@/components/night/trackProgress';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { getCountryCodeForRace } from '@/lib/raceCountries';

/**
 * One race weekend's global board, as the home loader projects it from
 * `home.getHomePageData`.
 *
 * A weekend rather than the season, because the season board told a visitor
 * arriving at round 13 that the leader was 678 points ahead over 12 races —
 * the size of the gap, not the terms of entry. There is no `displayName` here
 * on purpose: public boards are named by the handle the player chose for this
 * site (see `toPublicEntry` in the backend).
 */
export type WeekendBoard = {
  raceName: string;
  raceSlug: string;
  round: number;
  /** Everyone who scored, not just the five rendered. */
  playerCount: number;
  players: readonly {
    rank: number;
    userId: string;
    username: string;
    avatarUrl?: string;
    points: number;
  }[];
};

/** As `home.getHomePageData` returns it between seasons. */
export type SeasonPodium = {
  season: number;
  players: readonly {
    rank: number;
    userId: string;
    username: string;
    points: number;
    avatarUrl?: string;
  }[];
};

/** The leaders as a track: a car each, placed by points. */
function Standings({
  title,
  players,
  race,
}: {
  title: string;
  players: WeekendBoard['players'];
  race?: WeekendBoard;
}) {
  const countryCode = race && getCountryCodeForRace({ slug: race.raceSlug });
  const leader = players[0];
  if (!leader) {
    return null;
  }
  const floor = race ? 0 : trackFloor(players.map((player) => player.points));
  return (
    <article className="min-w-0">
      <h2>
        <Link
          to="/leaderboard"
          search={{ time: race ? 'weekend' : 'season' }}
          onClick={() =>
            captureAnalyticsEvent('landing_global_leaderboard_clicked', {
              source: 'landing_competition',
            })
          }
          className="flex min-h-14 items-center gap-3 py-2 text-xl font-black tracking-tight text-text hover:text-accent sm:text-2xl"
        >
          {countryCode ? <Flag code={countryCode} size="md" /> : null}
          <span className="min-w-0 flex-1">{title}</span>
          <ArrowRight
            aria-hidden
            strokeWidth={3}
            className="size-6 shrink-0 text-accent"
          />
        </Link>
      </h2>
      <div role="group" aria-label={`Global leaderboard for ${title}`}>
        <Track>
          {players.map((player) => (
            <TrackLane
              key={player.userId}
              player={player}
              rank={player.rank}
              points={player.points}
              progress={trackProgress(player.points, leader.points, floor)}
              mood={player.rank <= 3 ? 'happy' : 'ok'}
              name={player.username}
              renderRoad={
                hasProfile(player.username)
                  ? (road) => (
                      <Link
                        to="/p/$username"
                        params={{ username: player.username }}
                        search={{ from: undefined, fromLabel: undefined }}
                        {...road}
                      />
                    )
                  : undefined
              }
            />
          ))}
        </Track>
      </div>
    </article>
  );
}

export function CompetitionSection({
  board,
  podium,
  picksAnchorId,
}: {
  board: WeekendBoard | null;
  podium?: SeasonPodium | null;
  picksAnchorId: string | null;
}) {
  const season = podium?.players.length ? podium : null;
  const race = board?.players.length ? board : null;
  if (!season && !race) {
    return null;
  }
  const paired = season && race;
  return (
    <section aria-label="Global standings" className="py-8 sm:py-12">
      <div
        className={`landing-frame grid grid-cols-1 gap-8 lg:gap-12 ${paired || picksAnchorId ? 'md:grid-cols-2' : 'max-w-3xl'}`}
      >
        {season ? (
          <Standings
            title={`${season.season} final standings`}
            players={season.players}
          />
        ) : null}
        {race ? (
          <Standings
            title={race.raceName}
            race={race}
            players={paired ? race.players.slice(0, 3) : race.players}
          />
        ) : null}
        {picksAnchorId ? (
          <div className="self-center">
            <h2 className="gpp-display-h2">
              Everyone starts each Grand Prix on zero.
            </h2>
            <p className="mt-3 text-text-muted">
              Your points also count towards the season and any leagues you
              join.
            </p>
            <Button
              asChild
              variant="light"
              size="md"
              className="mt-5 max-sm:w-full"
            >
              <a
                href={`#${picksAnchorId}`}
                onClick={() =>
                  captureAnalyticsEvent('landing_hero_cta_clicked', {
                    placement: 'competition',
                  })
                }
              >
                Make your picks
              </a>
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
