import { matchRecurrence } from 'src/parsers/helpers/recurrence';
import { expect, it } from 'vitest';

it.each([
  'every day',
  'every 3 days',
  'every weekday',
  'every week',
  'every 2 weeks',
  'every week on Monday',
  'every 2 weeks on Tuesday',
  'every month',
  'every month on the 1st',
  'every month on the last',
  'every month on the last Friday',
  'every month on the 2nd last Friday',
  'every 6 months on the 1st Wednesday',
  'every January on the 15th',
  'every April and December on the 1st and 24th',
  'every year',
  'every hour',
  'every day at 5',
  'every day for 3 times',
  'every monday',
  'every Tuesday and Friday',
  'every other week',
  'every week until January 1 2031',
])('reads "%s" and leaves the card text after it', (rule) => {
  expect(matchRecurrence(rule)).toBe(rule);
  expect(matchRecurrence(`${rule} `)).toBe(rule);
  expect(matchRecurrence(`${rule} buy milk`)).toBe(rule);
  expect(matchRecurrence(`${rule} when done`)).toBe(rule);
});

it.each(['every', 'every foo', 'every!', 'foo', 'daily'])('takes "%s" for card text', (text) => {
  expect(matchRecurrence(text)).toBeNull();
});
