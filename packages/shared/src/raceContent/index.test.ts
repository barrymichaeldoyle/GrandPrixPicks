import { describe, expect, it } from 'vitest';

import { getCircuit } from '../circuits';
import { listRaceContent, parseRaceContent, raceContentLinks } from './index';

const pieces = listRaceContent();

describe.skipIf(pieces.length === 0)('registered race content', () => {
  it.each(pieces.map((entry) => [`${entry.kind} ${entry.key}`, entry]))(
    '%s parses, cites its links and names a real key',
    (_name, { key, kind, piece }) => {
      const blocks = parseRaceContent(piece.body);
      expect(blocks.length).toBeGreaterThan(0);

      const listed = new Set(piece.sources.map((source) => source.href));
      for (const href of raceContentLinks(blocks)) {
        expect(listed, `${href} is linked but not in sources`).toContain(href);
      }
      for (const source of piece.sources) {
        expect(source.href).toMatch(/^https:\/\//);
      }
      if (piece.reviewedAt !== null) {
        expect(piece.reviewedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(piece.sources.length).toBeGreaterThan(0);
      }
      if (kind === 'circuit') {
        expect(getCircuit(key), `unknown circuit ${key}`).not.toBeNull();
      } else {
        expect(key).toMatch(/^[a-z-]+-\d{4}$/);
      }
    },
  );
});
