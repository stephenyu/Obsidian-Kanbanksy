import 'moment/locale/de';
import 'moment/locale/en-gb';
import { moment } from 'obsidian';
import { getDefaultLocale } from 'src/components/Editor/datePickerLocale';
import { afterEach, beforeEach, expect, it } from 'vitest';

const chosen = (day: number | null) => ({ getSetting: () => day }) as any;

beforeEach(() => void moment.locale('de'));
afterEach(() => void moment.locale('en'));

it('follows the language of the app', () => {
  const locale = getDefaultLocale(chosen(null));

  expect(locale.firstDayOfWeek).toBe(1);
  expect(locale.weekdays.longhand[0]).toBe('Sonntag');
  expect(locale.months.longhand[2]).toBe('März');
});

it('lets Sunday be chosen where weeks start on Monday', () => {
  expect(getDefaultLocale(chosen(0)).firstDayOfWeek).toBe(0);
});

it('starts on Sunday in English, whatever the region', () => {
  moment.locale('en-gb');
  expect(getDefaultLocale(chosen(null)).firstDayOfWeek).toBe(0);
});
