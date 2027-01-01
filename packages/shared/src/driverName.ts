/**
 * A driver's name as the two rows it is drawn in: first name over surname.
 * Everything after the first word is the surname, so "Nyck de Vries" keeps
 * his "de". A one-word name has no first row.
 */
export function splitDriverName(displayName: string): {
  first: string | null;
  last: string;
} {
  const [first = '', ...rest] = displayName.trim().split(/\s+/);
  return rest.length > 0
    ? { first, last: rest.join(' ') }
    : { first: null, last: first };
}
