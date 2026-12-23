import { Link } from '@tanstack/react-router';
import { hasProfile } from '@grandprixpicks/shared/displayName';

import { ArrowRight, Trophy } from 'lucide-react';

import { primaryButtonStyles } from '@/components/Button/Button';
import { Flag } from '@/components/Flag';
import { captureAnalyticsEvent } from '@/lib/analytics';
import { podiumClasses } from '@/lib/podium';
import { sizedAvatarUrl } from '@/lib/avatar';
import { getCountryCodeForRace } from '@/lib/raceCountries';

import { PointsCell } from './TimingTower';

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

function PlayerAvatar({ name, url }: { name: string; url?: string }) {
  if (url) {
    return (
      <img
        src={sizedAvatarUrl(url, 28)}
        alt=""
        width={28}
        height={28}
        className="h-7 w-7 shrink-0 rounded-full object-cover"
        loading="lazy"
        decoding="async"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-text-muted"
    >
      {(name || '?').slice(0, 1).toUpperCase()}
    </span>
  );
}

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
  return (
    <article className="@container min-w-0">
      <h2>
        <Link
          to="/leaderboard"
          search={{ time: race ? 'weekend' : 'season' }}
          onClick={() =>
            captureAnalyticsEvent('landing_global_leaderboard_clicked', {
              source: 'landing_competition',
            })
          }
          className="flex min-h-14 items-center gap-2 py-2 font-black text-white uppercase italic hover:text-accent @sm:gap-3 @md:text-xl"
        >
          {race ? (
            countryCode ? (
              <Flag code={countryCode} size="sm" />
            ) : null
          ) : (
            <Trophy className="size-5 shrink-0 text-podium-gold" aria-hidden />
          )}
          <span>{title}</span>
          {race ? (
            <span className="gpp-label ml-auto hidden shrink-0 text-text-muted not-italic @sm:block">
              Round {race.round}
            </span>
          ) : null}
          <ArrowRight
            aria-hidden
            className={`size-5 shrink-0 text-accent ${race ? 'ml-auto @sm:ml-0' : 'ml-auto'}`}
          />
        </Link>
      </h2>
      <ol aria-label={`Global leaderboard for ${title}`} className="grid gap-1">
        {players.map((player) => {
          const first = player.rank === 1;
          const gap = leader.points - player.points;
          const row = (
            <>
              <span
                className={`gpp-mono grid size-8 shrink-0 place-items-center rounded-sm text-sm font-bold ${podiumClasses(player.rank) ?? 'bg-surface-elevated text-text-muted'}`}
              >
                P{player.rank}
              </span>
              <span className="hidden @sm:block">
                <PlayerAvatar name={player.username} url={player.avatarUrl} />
              </span>
              <span
                className={`min-w-0 flex-1 [overflow-wrap:anywhere] ${first ? 'text-base font-bold @sm:text-lg' : 'text-sm font-semibold'}`}
              >
                {player.username}
              </span>
              {gap > 0 ? (
                <span className="gpp-mono hidden text-xs text-text-muted @md:inline">
                  <span className="sr-only">Gap to first </span>−{gap}
                </span>
              ) : null}
              <PointsCell
                points={player.points}
                className={`shrink-0 text-right @md:min-w-24 ${first ? 'text-lg' : 'text-sm'}`}
              />
            </>
          );
          const style = `flex items-center gap-2 px-3 py-2 @sm:gap-3 @sm:px-4 ${first ? 'min-h-16 bg-surface-elevated' : 'min-h-12 bg-broadcast-row'}`;
          return (
            <li key={player.userId} className="min-w-0">
              {hasProfile(player.username) ? (
                <Link
                  to="/p/$username"
                  params={{ username: player.username }}
                  search={{ from: undefined, fromLabel: undefined }}
                  className={`${style} hover:text-accent`}
                >
                  {row}
                </Link>
              ) : (
                <div className={style}>{row}</div>
              )}
            </li>
          );
        })}
      </ol>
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
    <section
      aria-label="Global standings"
      className="border-y border-white/10 py-6 sm:py-9"
    >
      <div
        className={`landing-frame grid grid-cols-1 gap-5 lg:gap-12 ${paired || picksAnchorId ? 'md:grid-cols-2' : 'max-w-3xl'}`}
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
            <h2 className="broadcast-title">Weekend standings</h2>
            <p className="gpp-reading-copy-lg mt-3 text-text-muted">
              Everyone starts each Grand Prix on zero. Your points also count
              towards the season and any leagues you join.
            </p>
            <a
              href={`#${picksAnchorId}`}
              className={`mt-6 ${primaryButtonStyles('md')}`}
              onClick={() =>
                captureAnalyticsEvent('landing_hero_cta_clicked', {
                  placement: 'competition',
                })
              }
            >
              Make your picks <ArrowRight size={20} aria-hidden />
            </a>
          </div>
        ) : null}
      </div>
    </section>
  );
}
