/**
 * The sidebar list bar's decisions, apart from any card (`todos/list-tabs.ts`): whether it is
 * drawn, its tabs and the one it shows, a step through them, the lists under a tab, and when a
 * gesture across it is a swipe, in either direction.
 */

import { describe, expect, it } from 'vitest';

import { resolveTodos } from '../src/todos/config';
import {
  ALL_LISTS,
  listTabsOn,
  listsUnder,
  resolveTab,
  stepTab,
  swipeAbandoned,
  swipeStep,
  tabKeys,
} from '../src/todos/list-tabs';
import type { ListModel } from '../src/todos/model';

const list = (id: string) => ({ id, name: id }) as unknown as ListModel;
const LISTS = [list('todo.work'), list('todo.ptsa'), list('todo.hoa')];

describe('whether the bar is drawn', () => {
  it('is off by default, whatever the lists', () => {
    expect(listTabsOn(resolveTodos(undefined), LISTS)).toBe(false);
  });

  it('is drawn once turned on, with two lists or more shown', () => {
    const todos = resolveTodos({ sidebar_list_tabs: true });
    expect(listTabsOn(todos, LISTS)).toBe(true);
    expect(listTabsOn(todos, LISTS.slice(0, 2))).toBe(true);
    expect(listTabsOn(todos, LISTS.slice(0, 1))).toBe(false);
    expect(listTabsOn(todos, [])).toBe(false);
  });
});

describe('the bar’s tabs', () => {
  it('start with All, then each list in order', () => {
    expect(tabKeys(resolveTodos({ sidebar_list_tabs: true }), LISTS)).toEqual([
      ALL_LISTS,
      'todo.work',
      'todo.ptsa',
      'todo.hoa',
    ]);
  });

  it('leave All out where it is not offered', () => {
    expect(
      tabKeys(resolveTodos({ sidebar_list_tabs: true, sidebar_list_tabs_all: false }), LISTS),
    ).toEqual(['todo.work', 'todo.ptsa', 'todo.hoa']);
  });
});

describe('the tab shown', () => {
  const keys = [ALL_LISTS, 'todo.work', 'todo.ptsa'];

  it('is the viewer’s pick where the bar has it', () => {
    expect(resolveTab(keys, 'todo.ptsa', ALL_LISTS)).toBe('todo.ptsa');
  });

  it('is the author’s default where the pick is gone or there is none', () => {
    expect(resolveTab(keys, 'todo.gone', 'todo.work')).toBe('todo.work');
    expect(resolveTab(keys, undefined, 'todo.work')).toBe('todo.work');
  });

  it('is the first tab where neither is on the bar', () => {
    expect(resolveTab(['todo.work', 'todo.ptsa'], undefined, ALL_LISTS)).toBe('todo.work');
    expect(resolveTab(keys, undefined, 'todo.gone')).toBe(ALL_LISTS);
  });
});

describe('a step through the bar', () => {
  const keys = [ALL_LISTS, 'todo.work', 'todo.ptsa'];

  it('moves to the next tab or the one before, and stops at either end', () => {
    expect(stepTab(keys, ALL_LISTS, 1)).toBe('todo.work');
    expect(stepTab(keys, 'todo.work', -1)).toBe(ALL_LISTS);
    expect(stepTab(keys, 'todo.ptsa', 1)).toBeUndefined();
    expect(stepTab(keys, ALL_LISTS, -1)).toBeUndefined();
    expect(stepTab(keys, 'todo.gone', 1)).toBeUndefined();
  });
});

describe('the lists under a tab', () => {
  it('are every list under All, else the one it names', () => {
    expect(listsUnder(LISTS, ALL_LISTS)).toEqual(LISTS);
    expect(listsUnder(LISTS, 'todo.ptsa')).toEqual([LISTS[1]]);
    expect(listsUnder(LISTS, 'todo.gone')).toEqual([]);
  });
});

describe('a gesture across the bar', () => {
  const start = { x: 100, y: 100 };

  it('is abandoned once past the slop it moves more down than across, so the list scrolls', () => {
    expect(swipeAbandoned(start, 103, 125, 10, 1.5)).toBe(true);
    expect(swipeAbandoned(start, 103, 104, 10, 1.5)).toBe(false);
    expect(swipeAbandoned(start, 130, 105, 10, 1.5)).toBe(false);
  });

  it('steps to the next tab toward the start, the one before toward the end', () => {
    expect(swipeStep(start, 30, 105, 50, 1.5, false)).toBe(1);
    expect(swipeStep(start, 170, 105, 50, 1.5, false)).toBe(-1);
  });

  it('mirrors in a bar that runs right to left', () => {
    expect(swipeStep(start, 30, 105, 50, 1.5, true)).toBe(-1);
    expect(swipeStep(start, 170, 105, 50, 1.5, true)).toBe(1);
  });

  it('steps nowhere short of the distance, or moving too far down', () => {
    expect(swipeStep(start, 140, 100, 50, 1.5, false)).toBe(0);
    expect(swipeStep(start, 170, 160, 50, 1.5, false)).toBe(0);
  });
});
