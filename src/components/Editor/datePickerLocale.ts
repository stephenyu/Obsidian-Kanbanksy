import { moment } from 'obsidian';
import { StateManager } from 'src/StateManager';

import { CustomLocale } from './flatpickr/types/locale';

/** The date picker in the language that Obsidian's moment uses */
export function getDefaultLocale(stateManager?: StateManager): CustomLocale {
  const data = moment.localeData();
  // The picker has always started on Sunday in English, whatever the region
  const weekStart = moment.locale().startsWith('en') ? 0 : data.firstDayOfWeek();

  return {
    weekdays: {
      shorthand: data.weekdaysShort() as CustomLocale['weekdays']['shorthand'],
      longhand: data.weekdays() as CustomLocale['weekdays']['longhand'],
    },
    months: {
      shorthand: data.monthsShort() as CustomLocale['months']['shorthand'],
      longhand: data.months() as CustomLocale['months']['longhand'],
    },
    firstDayOfWeek: stateManager?.getSetting('date-picker-week-start') ?? weekStart,
  };
}
