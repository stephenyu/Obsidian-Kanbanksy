import { h } from 'preact';
import { render } from 'preact/compat';
import { act } from 'preact/test-utils';
import { StateManager } from 'src/StateManager';
import { expect, it } from 'vitest';

it('stops updating a component that was removed', () => {
  const manager: StateManager = Object.create(StateManager.prototype);
  manager.stateReceivers = [];
  const Board = () => {
    manager.useState();
    return null as any;
  };
  const el = document.createElement('div');

  for (let i = 0; i < 3; i++) {
    act(() => render(h(Board, {}), el));
    expect(manager.stateReceivers).toHaveLength(1);
    act(() => render(null, el));
    expect(manager.stateReceivers).toHaveLength(0);
  }
});
