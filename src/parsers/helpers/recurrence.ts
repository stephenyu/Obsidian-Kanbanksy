const weekday = '(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?';
const month =
  '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const nth = `(?:\\d+(?:st|nd|rd|th)(?: +last)?|last)(?: +${weekday})?`;
const listOf = (part: string) => `${part}(?: +(?:and +)?${part})*`;

const recurrence = new RegExp(
  '^every +(?:(?:\\d+|other) +)?' +
    `(?:(?:hour|day|weekday|week|month|year)s?|${listOf(weekday)}|${listOf(month)})\\b` +
    `(?: +on +(?:the +)?${listOf(`(?:${nth}|${weekday})`)}\\b)?` +
    '(?: +at +\\d+\\b)?' +
    `(?: +for +\\d+ +times?\\b| +until +${month} +\\d+(?: +\\d{4})?\\b)?`,
  'i'
);

/** The rule at the start of `text`, without any card text that follows it */
export function matchRecurrence(text: string): string | null {
  return text.match(recurrence)?.[0] ?? null;
}
