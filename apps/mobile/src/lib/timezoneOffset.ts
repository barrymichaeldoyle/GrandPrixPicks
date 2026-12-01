/**
 * A timezone's current offset as `GMT+2`, `GMT-5`, `GMT+5:30` or `GMT`.
 *
 * Worked out from the wall clock rather than asked for with
 * `timeZoneName: 'shortOffset'`: Hermes on iOS answers that with a bare "GMT"
 * for every zone, which labelled New York and Tokyo the same.
 */
export function timezoneOffsetLabel(
  timeZone: string,
  at: Date = new Date(),
): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(at);
    function read(type: Intl.DateTimeFormatPartTypes) {
      return Number(parts.find((part) => part.type === type)?.value);
    }
    const wallClockAsUtc = Date.UTC(
      read('year'),
      read('month') - 1,
      read('day'),
      read('hour'),
      read('minute'),
      read('second'),
    );
    // The parts carry no milliseconds, so drop them from the instant too:
    // comparing against the raw time put every zone a minute out.
    const instant = Math.floor(at.getTime() / 1000) * 1000;
    const minutes = Math.round((wallClockAsUtc - instant) / 60_000);
    if (!Number.isFinite(minutes)) {
      return '';
    }
    if (minutes === 0) {
      return 'GMT';
    }
    const sign = minutes > 0 ? '+' : '-';
    const hours = Math.floor(Math.abs(minutes) / 60);
    const rest = Math.abs(minutes) % 60;
    return `GMT${sign}${hours}${rest ? `:${String(rest).padStart(2, '0')}` : ''}`;
  } catch {
    return '';
  }
}
