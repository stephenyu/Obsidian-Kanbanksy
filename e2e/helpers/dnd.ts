// The plugin's own drag and drop: pointer events on the card or the list grip
import { browser } from '@wdio/globals';

import { card, lane } from './board';

type Element = ReturnType<typeof browser.$> | WebdriverIO.Element;
interface Point {
  x: number;
  y: number;
}

async function at(el: Element, fx: number, fy: number): Promise<Point> {
  const { x, y } = await (await el).getLocation();
  const { width, height } = await (await el).getSize();
  return { x: Math.round(x + width * fx), y: Math.round(y + height * fy) };
}

/**
 * Presses at `from`, moves to `to` and releases. The moves are spread over many
 * frames, because the plugin reads one pointer position per animation frame.
 */
export async function drag(from: Point, to: Point, steps = 12) {
  const action = browser.action('pointer', { parameters: { pointerType: 'mouse' } });
  action
    .move({ ...from, duration: 0 })
    .down()
    .pause(100);
  for (let i = 1; i <= steps; i++) {
    action
      .move({
        x: Math.round(from.x + ((to.x - from.x) * i) / steps),
        y: Math.round(from.y + ((to.y - from.y) * i) / steps),
        duration: 30,
      })
      .pause(30);
  }
  await action.pause(300).up().perform();
  // The drop is applied after the drop animation
  await browser.pause(500);
}

/** Drags a card so that it lands at `to[1]` of list `to[0]`, counted before the move */
export async function dragCard(from: [number, number], to: [number, number]) {
  const source = await card(...from);
  const cards = await (await lane(to[0])).$$('.kanban-plugin__item-wrapper');
  const count = await cards.length;
  let target: Point;
  if (to[1] < count) {
    target = await at(cards[to[1]], 0.5, 0.25);
  } else if (count) {
    target = await at(cards[count - 1], 0.5, 1);
    target.y += 15;
  } else {
    target = await at((await lane(to[0])).$('.kanban-plugin__lane-items'), 0.5, 0.5);
  }
  await drag(await at(source, 0.5, 0.5), target);
}

/** Drags a list by its grip onto the position of another list */
export async function dragList(from: number, to: number) {
  const grip = (await lane(from)).$('.kanban-plugin__lane-grip');
  const target = (await lane(to)).$('.kanban-plugin__lane-header-wrapper');
  await drag(await at(grip, 0.5, 0.5), await at(target, to > from ? 0.75 : 0.25, 0.5));
}
