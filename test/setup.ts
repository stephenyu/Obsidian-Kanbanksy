import { vi } from 'vitest';

// These packages require('obsidian') themselves, which the alias can't reach
vi.mock('obsidian-dataview', () => ({ getAPI: (): null => null }));
vi.mock('obsidian-daily-notes-interface', () => ({}));

// Globals that Obsidian adds to the page
const g = globalThis as any;

g.activeWindow = window;

Object.assign(Array.prototype, {
  first(this: unknown[]) {
    return this[0];
  },
  last(this: unknown[]) {
    return this[this.length - 1];
  },
  contains(this: unknown[], value: unknown) {
    return this.includes(value);
  },
  remove(this: unknown[], value: unknown) {
    const index = this.indexOf(value);
    if (index > -1) this.splice(index, 1);
  },
});

Object.assign(String.prototype, {
  contains(this: string, value: string) {
    return this.includes(value);
  },
});

// Node's own localStorage hides the one from jsdom
Object.defineProperty(window, 'localStorage', { value: { getItem: (): string | null => null } });

g.createDiv = () => document.createElement('div');

Object.defineProperty(Node.prototype, 'win', { get: () => window });
