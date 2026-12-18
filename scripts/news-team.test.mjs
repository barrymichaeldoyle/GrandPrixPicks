import assert from 'node:assert/strict';
import test from 'node:test';

import { suggestStoryTeam, suggestTeam } from './news-team.mjs';

const TEAMS = [
  'Mercedes',
  'Cadillac',
  'Red Bull Racing',
  'Racing Bulls',
  'McLaren',
  'Aston Martin',
];
const DRIVERS = [
  { name: 'Antonelli', team: 'Mercedes' },
  { name: 'Russell', team: 'Mercedes' },
  { name: 'Bottas', team: 'Cadillac' },
  { name: 'Verstappen', team: 'Red Bull Racing' },
  { name: 'Lindblad', team: 'Racing Bulls' },
];

test('a team named in the headline', () => {
  assert.deepEqual(
    suggestTeam(
      "Herta turned down Cadillac's reserve role to keep racing",
      TEAMS,
      DRIVERS,
    ),
    { team: 'Cadillac', names: ['Cadillac'] },
  );
});

test('a driver on the roster', () => {
  assert.deepEqual(
    suggestTeam(
      'FIA unveils a €3,000–4,000 Global Kart, with Antonelli as ambassador',
      TEAMS,
      DRIVERS,
    ),
    { team: 'Mercedes', names: ['Antonelli'] },
  );
});

test('a team and its own driver still point at one team', () => {
  assert.deepEqual(
    suggestTeam('Russell signs a new Mercedes deal', TEAMS, DRIVERS),
    { team: 'Mercedes', names: ['Mercedes', 'Russell'] },
  );
});

test('two teams stay neutral', () => {
  assert.equal(
    suggestTeam('Bottas and Russell trade fastest laps', TEAMS, DRIVERS),
    null,
  );
});

test('nobody named stays neutral', () => {
  assert.equal(
    suggestTeam('F1 confirms a 24-race calendar for 2027', TEAMS, DRIVERS),
    null,
  );
});

test('the short Red Bull name, without catching Racing Bulls', () => {
  assert.deepEqual(
    suggestTeam('Red Bull names a new technical director', TEAMS, DRIVERS),
    { team: 'Red Bull Racing', names: ['Red Bull'] },
  );
  assert.deepEqual(
    suggestTeam('Racing Bulls confirm a new livery date', TEAMS, DRIVERS),
    { team: 'Racing Bulls', names: ['Racing Bulls'] },
  );
});

test('a name inside a longer word is not a mention', () => {
  assert.equal(suggestTeam('Mercedesstrasse reopens', TEAMS, DRIVERS), null);
});

test('the headline decides when the body names several teams', () => {
  assert.deepEqual(
    suggestStoryTeam(
      'Lambiase joins McLaren as chief racing officer on 1 July 2027',
      "Gianpiero Lambiase, Verstappen's race engineer for his whole Red Bull career, will report to Andrea Stella at McLaren. Tom McCullough joins Red Bull from Aston Martin as head of racing in January.",
      TEAMS,
      DRIVERS,
    ),
    { team: 'McLaren', names: ['McLaren'] },
  );
});

test('a headline naming two teams stays neutral', () => {
  assert.equal(
    suggestStoryTeam(
      'Bottas and Russell trade fastest laps',
      'Cadillac and Mercedes both ran long.',
      TEAMS,
      DRIVERS,
    ),
    null,
  );
});
