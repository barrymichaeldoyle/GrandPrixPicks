/**
 * The legend under a circuit map on a race weekend page: the turn numbers
 * the map prints, paired with the corner names the circuit piece already
 * uses. Only names the piece mentions, so the legend makes no claim the
 * reviewed prose does not, and only corners known by a name, not "Turn 8".
 * A circuit with no entry gets a map without a legend.
 *
 * Keyed by circuit slug (`circuits.ts`); the turn numbers are F1's, as drawn
 * by `circuitLaps.ts`. `namedCorners.test.ts` checks both halves.
 */
const NAMED_CORNERS: Readonly<
  Record<string, readonly (readonly [string, string])[]>
> = {
  sakhir: [['1', 'Schumacher']],
  suzuka: [
    ['7', 'Dunlop'],
    ['8', 'Degner'],
    ['11', 'The Hairpin'],
    ['15', '130R'],
  ],
  'gilles-villeneuve': [['14', 'Wall of Champions']],
  monaco: [
    ['1', 'Sainte Devote'],
    ['3', 'Massenet'],
    ['10', 'Nouvelle Chicane'],
  ],
  silverstone: [
    ['7', 'Luffield'],
    ['10', 'Maggotts'],
    ['11', 'Becketts'],
    ['13', 'Chapel'],
  ],
  spa: [
    ['1', 'La Source'],
    ['2', 'Eau Rouge'],
    ['3', 'Raidillon'],
  ],
  monza: [
    ['1', 'Variante del Rettifilo'],
    ['11', 'Curva Alboreto'],
  ],
  madring: [['12', 'La Monumental']],
  'mexico-city': [['17', 'Nigel Mansell']],
  interlagos: [['1', 'Senna S']],
};

export function getNamedCorners(
  circuitSlug: string | undefined,
): readonly (readonly [string, string])[] {
  return (circuitSlug && NAMED_CORNERS[circuitSlug]) || [];
}
