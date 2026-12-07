import { getCircuitForRace } from '../circuits';
import { albertPark } from './circuits/albertPark';
import { baku } from './circuits/baku';
import { cota } from './circuits/cota';
import { gillesVilleneuve } from './circuits/gillesVilleneuve';
import { hungaroring } from './circuits/hungaroring';
import { interlagos } from './circuits/interlagos';
import { istanbulPark } from './circuits/istanbulPark';
import { jeddah } from './circuits/jeddah';
import { lasVegas } from './circuits/lasVegas';
import { lusail } from './circuits/lusail';
import { madring } from './circuits/madring';
import { marinaBay } from './circuits/marinaBay';
import { mexicoCity } from './circuits/mexicoCity';
import { miami } from './circuits/miami';
import { monaco } from './circuits/monaco';
import { monza } from './circuits/monza';
import { portimao } from './circuits/portimao';
import { redBullRing } from './circuits/redBullRing';
import { sakhir } from './circuits/sakhir';
import { shanghai } from './circuits/shanghai';
import { silverstone } from './circuits/silverstone';
import { spa } from './circuits/spa';
import { suzuka } from './circuits/suzuka';
import { yasMarina } from './circuits/yasMarina';
import { abuDhabi2027 } from './races/2027/abuDhabi2027';
import { australia2027 } from './races/2027/australia2027';
import { bahrain2027 } from './races/2027/bahrain2027';
import { belgium2027 } from './races/2027/belgium2027';
import { japan2027 } from './races/2027/japan2027';
import { monaco2027 } from './races/2027/monaco2027';
import { portugal2027 } from './races/2027/portugal2027';
import { saudiArabia2027 } from './races/2027/saudiArabia2027';
import { spain2027 } from './races/2027/spain2027';
import { turkiye2027 } from './races/2027/turkiye2027';
import { getNamedCorners } from './namedCorners';
import type { RaceContentPiece } from './types';

export type { RaceContentPiece, RaceContentSource } from './types';
export {
  parseRaceContent,
  raceContentLinks,
  raceContentPlainText,
  RaceContentSyntaxError,
  type RaceContentBlock,
  type RaceContentInline,
} from './markup';

/**
 * From this season, `/races/<slug>` is the one page for a Grand Prix weekend,
 * game and reading together, and the mobile race screen carries the same
 * sections. See `docs/race-weekend-page.md`.
 */
export const FIRST_WEEKEND_PAGE_SEASON = 2027;

export function hasWeekendPage(race: { season: number }): boolean {
  return race.season >= FIRST_WEEKEND_PAGE_SEASON;
}

/** The same answer from a race slug ("australia-2027") alone. */
export function slugHasWeekendPage(raceSlug: string): boolean {
  const year = /-(\d{4})$/.exec(raceSlug)?.[1];
  return year !== undefined && Number(year) >= FIRST_WEEKEND_PAGE_SEASON;
}

/**
 * Circuit pieces, by circuit slug (`circuits.ts`). A piece describes a place,
 * so it outlives any one season's race there. Add a file under `circuits/`
 * and a line here.
 */
const CIRCUIT_PIECES: Readonly<Record<string, RaceContentPiece>> = {
  'albert-park': albertPark,
  baku,
  cota,
  'gilles-villeneuve': gillesVilleneuve,
  hungaroring,
  interlagos,
  'istanbul-park': istanbulPark,
  jeddah,
  'las-vegas': lasVegas,
  lusail,
  madring,
  'marina-bay': marinaBay,
  'mexico-city': mexicoCity,
  miami,
  monaco,
  monza,
  portimao,
  'red-bull-ring': redBullRing,
  sakhir,
  shanghai,
  silverstone,
  spa,
  suzuka,
  'yas-marina': yasMarina,
};

/**
 * Weekend notes, by race slug. Only for a weekend with something of its own
 * to say; most have none. Files live under `races/<year>/`.
 */
const RACE_NOTES: Readonly<Record<string, RaceContentPiece>> = {
  'abu-dhabi-2027': abuDhabi2027,
  'australia-2027': australia2027,
  'bahrain-2027': bahrain2027,
  'belgium-2027': belgium2027,
  'japan-2027': japan2027,
  'monaco-2027': monaco2027,
  'portugal-2027': portugal2027,
  'saudi-arabia-2027': saudiArabia2027,
  'spain-2027': spain2027,
  'turkiye-2027': turkiye2027,
};

function published(
  piece: RaceContentPiece | undefined,
): RaceContentPiece | null {
  return piece?.reviewedAt ? piece : null;
}

/** The reviewed circuit piece for the venue a race is run at, or null. */
export function getCircuitPieceForRace(
  raceSlug: string,
): RaceContentPiece | null {
  const circuit = getCircuitForRace(raceSlug);
  return circuit ? published(CIRCUIT_PIECES[circuit.slug]) : null;
}

/**
 * The circuit map's legend for a race: turn numbers paired with the corner
 * names its reviewed circuit piece uses. Empty until the piece is reviewed.
 */
export function getNamedCornersForRace(
  raceSlug: string,
): readonly (readonly [string, string])[] {
  return getCircuitPieceForRace(raceSlug)
    ? getNamedCorners(getCircuitForRace(raceSlug)?.slug)
    : [];
}

/** The reviewed weekend notes for a race, or null. */
export function getRaceNotes(raceSlug: string): RaceContentPiece | null {
  return published(RACE_NOTES[raceSlug]);
}

/** Every registered piece, drafts included, for tests and lint scripts. */
export function listRaceContent(): readonly {
  key: string;
  kind: 'circuit' | 'race';
  piece: RaceContentPiece;
}[] {
  return [
    ...Object.entries(CIRCUIT_PIECES).map(([key, piece]) => ({
      key,
      kind: 'circuit' as const,
      piece,
    })),
    ...Object.entries(RACE_NOTES).map(([key, piece]) => ({
      key,
      kind: 'race' as const,
      piece,
    })),
  ];
}
