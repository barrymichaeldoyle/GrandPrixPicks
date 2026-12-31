import { describe, expect, it } from 'vitest';

import { newsSubject } from './newsSubject';

const drivers = [
  { code: 'VER', lastName: 'Verstappen' },
  { code: 'HAD', lastName: 'Hadjar' },
  { code: 'ANT', lastName: 'Antonelli' },
  { code: 'STR', lastName: 'Stroll' },
  { code: 'GAS', lastName: 'Gasly' },
  { code: 'NOR', lastName: 'Norris' },
  { code: 'PER', lastName: 'Pérez' },
];
const teams = ['Red Bull Racing', 'McLaren', 'Haas', 'Mercedes'];

describe('newsSubject', () => {
  it.each([
    [
      'Red Bull used Hadjar to hold Antonelli in the pit lane',
      { kind: 'teams', teams: ['Red Bull Racing'] },
    ],
    [
      'Haas raced a 2027 prototype rear wing in Abu Dhabi',
      { kind: 'teams', teams: ['Haas'] },
    ],
    [
      "FIA rejects McLaren's review of Norris's Abu Dhabi penalty",
      { kind: 'teams', teams: ['McLaren'] },
    ],
    [
      'Stroll and Gasly reprimanded for impeding',
      { kind: 'drivers', codes: ['STR', 'GAS'] },
    ],
    [
      'Red Bull and McLaren go into Abu Dhabi level',
      { kind: 'teams', teams: ['Red Bull Racing', 'McLaren'] },
    ],
    [
      "Hirakawa drives Verstappen's Haas in Las Vegas FP1",
      { kind: 'teams', teams: ['Haas'] },
    ],
    ["Verstappen's penalty stands", { kind: 'drivers', codes: ['VER'] }],
    ['Verstappen skips the test', { kind: 'drivers', codes: ['VER'] }],
    ['Perez stays at the team', { kind: 'drivers', codes: ['PER'] }],
    ['Pirelli brings C3, C4 and C5', { kind: 'topic' }],
  ])('%s', (headline, subject) => {
    expect(newsSubject(headline, drivers, teams)).toEqual(subject);
  });
});
