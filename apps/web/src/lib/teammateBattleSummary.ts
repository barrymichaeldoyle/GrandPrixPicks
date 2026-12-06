/** The fields of one driver's head-to-head record the summary reads. */
type BattleRecord = {
  displayName: string;
  total: number;
  qualifying: number;
  race: number;
  sprintQualifying: number;
  sprint: number;
};

/**
 * One pairing's record as a sentence, for the screen reader in place of the
 * tally bars. Once every round is run the record is final, so it says who
 * beat whom rather than who leads.
 */
export function teammateBattleSummary(
  lead: BattleRecord,
  trail: BattleRecord,
  includeSprints: boolean,
  seasonComplete: boolean,
): string {
  const result =
    lead.total === trail.total
      ? `${lead.displayName} and ${trail.displayName} ${seasonComplete ? 'finished' : 'are'} tied at ${lead.total} wins each.`
      : `${lead.displayName} ${seasonComplete ? 'beat' : 'leads'} ${trail.displayName} by ${lead.total} wins to ${trail.total}.`;
  const standard = `Qualifying: ${lead.qualifying} to ${trail.qualifying}. Race: ${lead.race} to ${trail.race}.`;
  const sprint = includeSprints
    ? `Sprint qualifying: ${lead.sprintQualifying} to ${trail.sprintQualifying}. Sprint: ${lead.sprint} to ${trail.sprint}.`
    : '';

  return `${result} ${standard} ${sprint}`.trim();
}
