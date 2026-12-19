/**
 * The sidebar's list bar in a card (`todos.sidebar_list_tabs`), with the real `todos.js` behind the
 * card's own loader and only Home Assistant and the layout's sizes faked: off by default, and then
 * drawing exactly what it drew before; on, a tab per shown list and All, a press showing one list
 * alone at the sidebar's whole height while Today keeps counting every list; the pick remembered on
 * the device; and a swipe across Lists mode stepping through the bar without ever switching Today
 * and Lists. Friday, November 20, 2026, 10:00 UTC.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { TODO_CHOICE_STORAGE_KEY } from '../src/utils/todo-choice';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const ANNA = 'calendar.anna';
const CHORES = 'todo.chores';
const SHOPPING = 'todo.shopping';
const SCHOOL = 'todo.school';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

const LISTS = {
  [CHORES]: { state: '3', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [SHOPPING]: { state: '5', attributes: { supported_features: 15, friendly_name: 'Shopping' } },
  [SCHOOL]: { state: '2', attributes: { supported_features: 127, friendly_name: 'School' } },
};

const ITEMS = {
  [CHORES]: [
    pushed('w1', 'Water the plants', { due: '2026-11-19' }),
    pushed('b1', 'Bins out', { due: '2026-11-20' }),
    pushed('d1', 'Dust the shelves'),
  ],
  [SHOPPING]: ['Milk', 'Eggs', 'Bread', 'Apples', 'Oranges'].map((name) =>
    pushed(name.toLowerCase(), name),
  ),
  [SCHOOL]: [pushed('h1', 'Homework', { due: '2026-11-23' }), pushed('f1', 'Field trip form')],
};

function home() {
  const fake = fakeTodoHass({ lists: LISTS });
  const hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: {
        entity_id: ANNA,
        state: 'off',
        attributes: { friendly_name: 'Anna' },
        last_changed: '2026-11-20T08:00:00Z',
      },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
  return { fake, hass };
}

type Home = ReturnType<typeof home>;

const CARD = {
  todo_lists: [
    { entity: CHORES, color: '#43a047', label: 'mdi:broom', label_type: 'icon' },
    { entity: SHOPPING, color: '#fb8c00', label: '🛒' },
    SCHOOL,
  ],
  view: 'month',
  toolbar: { show: true, legend: 'menu', reset: true },
};
const TABS = { sidebar: 'open', sidebar_list_tabs: true };

const frames = { request: window.requestAnimationFrame, cancel: window.cancelAnimationFrame };
let recorder: Recorder;

beforeEach(() => {
  localStorage.clear();
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  window.requestAnimationFrame = (callback) =>
    setTimeout(() => callback(Date.now()), 16) as unknown as number;
  window.cancelAnimationFrame = (id) => clearTimeout(id);
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  recorder.uninstall();
  window.requestAnimationFrame = frames.request;
  window.cancelAnimationFrame = frames.cancel;
  localStorage.clear();
});

async function mount(todos: Record<string, unknown>, at: Home = home()): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...CARD, todos });
  card.hass = at.hass;
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, 1200);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  for (const [id, items] of Object.entries(ITEMS)) at.fake.push(id, items);
  await settle([card]);
  return card;
}

/** Hands the sidebar's observer its sizes, and lets it commit them in its frame. */
async function measure(card: Card, height = 400): Promise<void> {
  const tell = (selector: string, inline: number, block: number) => {
    for (const element of card.shadowRoot!.querySelectorAll(selector))
      deliverWidth(element, inline, block);
  };
  tell('.todo-sb', 320, height + 100);
  tell('.todo-sb-scroll', 304, height);
  tell('[data-measure="head"]', 304, 45);
  tell('[data-measure="row"]', 304, 44);
  tell('[data-measure="row2"]', 304, 60);
  tell('[data-measure="status"]', 304, 44);
  tell('[data-measure="more"]', 304, 28);
  tell('[data-measure="room"]', 200, 20);
  tell('.todo-sb-due', 50, 18);
  tell('.todo-sb-due-long', 50, 18);
  await vi.advanceTimersByTimeAsync(20);
  await settle([card]);
}

const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);
const $$ = (card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];

async function press(card: Card, selector: string): Promise<void> {
  const target = $(card, selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await settle([card]);
}

const blocks = (card: Card) =>
  $$(card, '.todo-sb-block[data-block-key]').map((block) => block.dataset.blockKey);
const tabs = (card: Card) => $$(card, '.todo-sb-tab').map((tab) => tab.dataset.tab);
const shown = (card: Card) => $(card, '.todo-sb-tab[aria-pressed="true"]')?.dataset.tab;
const rows = (card: Card, list: string) =>
  $$(card, `[data-block-key="list:${list}"] .todo-rows > [data-key]`).length;
const mode = (card: Card) => $(card, '.todo-sb-segment[aria-pressed="true"]')?.dataset.mode;
const todayCount = (card: Card) =>
  $(card, '.todo-sb-segment[data-mode="today"] .todo-count')?.textContent?.trim();

function choices(): Record<string, unknown>[] {
  const stored = JSON.parse(localStorage.getItem(TODO_CHOICE_STORAGE_KEY) ?? '{}') as object;
  return Object.values(
    Object.values(stored).find((member) => typeof member === 'object') ?? {},
  ) as Record<string, unknown>[];
}

/** A touch across an element, from one point to another, released there. */
function swipe(target: Element, from: [number, number], to: [number, number]): void {
  const contact = (type: string, [x, y]: [number, number]) =>
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        composed: true,
        cancelable: true,
        pointerType: 'touch',
        isPrimary: true,
        pointerId: 7,
        button: 0,
        clientX: x,
        clientY: y,
      }),
    );
  contact('pointerdown', from);
  contact('pointermove', [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]);
  contact('pointerup', to);
}

/** The sidebar's markup, Lit's markers left out. */
const markup = (card: Card) => $(card, '.todo-sb')!.outerHTML.replace(/<!--[^>]*-->/g, '');

describe('the list bar left off', () => {
  it('draws nothing of it, and swipes between Today and Lists as before', async () => {
    const card = await mount({ sidebar: 'open' });
    await measure(card);
    expect($(card, '.todo-sb-tabs')).toBeNull();
    expect(blocks(card)).toEqual([`list:${CHORES}`, `list:${SHOPPING}`, `list:${SCHOOL}`]);
    expect($(card, '.todo-sb')!.classList.contains('swipe-modes')).toBe(true);
    expect($(card, '.todo-sb')!.classList.contains('swipe-lists')).toBe(false);
    swipe($(card, '.todo-sb-scroll')!, [100, 100], [170, 105]);
    await settle([card]);
    expect(mode(card)).toBe('today');
  });

  it('draws the very same sidebar whatever its other options say, and stores nothing', async () => {
    const plain = await mount({ sidebar: 'open' });
    await measure(plain);
    const before = markup(plain);
    plain.remove();
    const set = await mount({
      sidebar: 'open',
      sidebar_list_tabs: false,
      sidebar_list_tabs_all: false,
      sidebar_list_swipe: false,
      sidebar_list_default: SHOPPING,
    });
    await measure(set);
    expect(markup(set)).toBe(before);
    expect(choices().some((choice) => 'sidebarList' in choice)).toBe(false);
  });
});

describe('the list bar', () => {
  it('draws All then each list, a disc in its color with its label or initial, its count and its name', async () => {
    const card = await mount(TABS);
    await measure(card);
    expect(tabs(card)).toEqual(['all', CHORES, SHOPPING, SCHOOL]);
    expect(shown(card)).toBe('all');
    expect(blocks(card)).toEqual([`list:${CHORES}`, `list:${SHOPPING}`, `list:${SCHOOL}`]);
    const tab = (id: string) => $(card, `.todo-sb-tab[data-tab="${id}"]`)!;
    expect(tab(CHORES).getAttribute('aria-label')).toBe('Chores, 3 to-dos');
    expect(tab('all').getAttribute('aria-label')).toBe('All, 10 to-dos');
    expect(tab(CHORES).getAttribute('style')).toContain('--calendar-card-todo-ring:#43a047');
    expect(tab(CHORES).querySelector('.todo-head-label .label-icon')).not.toBeNull();
    expect(tab(SHOPPING).querySelector('.todo-head-label')?.textContent).toContain('🛒');
    expect(tab(SCHOOL).querySelector('.todo-sb-tab-initial')?.textContent).toBe('S');
    expect(
      tab(CHORES).querySelector('.todo-sb-tab-icon > .todo-sb-tab-count')?.textContent?.trim(),
    ).toBe('3');
    // Each names its list under its disc, All included.
    expect($$(card, '.todo-sb-tab-name').map((name) => name.textContent?.trim())).toEqual([
      'All',
      'Chores',
      'Shopping',
      'School',
    ]);
    expect(tab(SHOPPING).querySelector('.todo-sb-tab-icon > .todo-sb-tab-name')).toBeNull();
    expect(tab(CHORES).querySelector('.todo-sb-tab-overdue')).not.toBeNull();
    expect(tab(SHOPPING).querySelector('.todo-sb-tab-overdue')).toBeNull();
    expect($(card, '.todo-sb-tabs')!.getAttribute('role')).toBe('group');
  });

  it('shows one list alone at the sidebar’s whole height, Today still counting every list', async () => {
    const card = await mount(TABS);
    await measure(card, 45 * 3 + 5 * 44);
    expect(rows(card, SHOPPING)).toBeLessThan(5);
    const count = todayCount(card);
    await press(card, `.todo-sb-tab[data-tab="${SHOPPING}"]`);
    await measure(card, 45 * 3 + 5 * 44);
    expect(shown(card)).toBe(SHOPPING);
    expect(blocks(card)).toEqual([`list:${SHOPPING}`]);
    expect(rows(card, SHOPPING)).toBe(5);
    expect(todayCount(card)).toBe(count);
    expect(choices()[0]).toMatchObject({ sidebarList: SHOPPING });

    await press(card, '.todo-sb-tab[data-tab="all"]');
    expect(blocks(card)).toEqual([`list:${CHORES}`, `list:${SHOPPING}`, `list:${SCHOOL}`]);
  });

  it('belongs to Lists mode: Today draws its sections across every list, and no bar', async () => {
    const card = await mount({ ...TABS, sidebar_mode: 'today', sidebar_list_default: SHOPPING });
    await measure(card, 600);
    expect(mode(card)).toBe('today');
    expect($(card, '.todo-sb-tabs')).toBeNull();
    expect(blocks(card)).toEqual(['overdue', 'today', 'coming']);
    await press(card, '.todo-sb-segment[data-mode="lists"]');
    expect(shown(card)).toBe(SHOPPING);
  });

  it('starts on the author’s default, and on the first list where All is not offered', async () => {
    const named = await mount({ ...TABS, sidebar_list_default: SCHOOL });
    expect(shown(named)).toBe(SCHOOL);
    expect(blocks(named)).toEqual([`list:${SCHOOL}`]);
    named.remove();
    const noAll = await mount({ ...TABS, sidebar_list_tabs_all: false });
    expect(tabs(noAll)).toEqual([CHORES, SHOPPING, SCHOOL]);
    expect(shown(noAll)).toBe(CHORES);
  });

  it('remembers the pick on the device, and Reset returns to the default', async () => {
    const at = home();
    const card = await mount(TABS, at);
    await press(card, `.todo-sb-tab[data-tab="${SCHOOL}"]`);
    card.remove();
    const again = await mount(TABS, at);
    expect(shown(again)).toBe(SCHOOL);
    await press(again, '.reset-button');
    expect(shown(again)).toBe('all');
    expect(choices().some((choice) => 'sidebarList' in choice)).toBe(false);
  });

  it('leaves out a list the filter hides, and falls back where it was shown', async () => {
    const card = await mount({ ...TABS, sidebar_list_default: SHOPPING });
    expect(shown(card)).toBe(SHOPPING);
    await press(card, '.legend-button');
    $(card, `.legend-menu-row[data-calendar="${SHOPPING}"] input`)!.click();
    await settle([card]);
    expect(tabs(card)).toEqual(['all', CHORES, SCHOOL]);
    expect(shown(card)).toBe('all');
  });
});

describe('a swipe across the list bar’s lists', () => {
  it('steps through the bar, stopping at either end, and never switches Today and Lists', async () => {
    const card = await mount(TABS);
    await measure(card);
    const surface = $(card, '.todo-sb-scroll')!;
    expect($(card, '.todo-sb')!.classList.contains('swipe-lists')).toBe(true);
    expect($(card, '.todo-sb')!.classList.contains('swipe-modes')).toBe(false);
    // Toward the inline end from All: nothing before it, and no switch to Today either.
    swipe(surface, [170, 100], [240, 104]);
    await settle([card]);
    expect([mode(card), shown(card)]).toEqual(['lists', 'all']);
    for (const next of [CHORES, SHOPPING, SCHOOL, SCHOOL]) {
      swipe($(card, '.todo-sb-scroll')!, [240, 100], [170, 104]);
      await settle([card]);
      expect([mode(card), shown(card)]).toEqual(['lists', next]);
    }
    swipe($(card, '.todo-sb-scroll')!, [170, 100], [240, 104]);
    await settle([card]);
    expect(shown(card)).toBe(SHOPPING);
    expect(choices()[0]).toMatchObject({ sidebarList: SHOPPING });
    expect(choices()[0].sidebarMode).toBeUndefined();
  });

  it('leaves a vertical scroll alone', async () => {
    const card = await mount(TABS);
    await measure(card);
    swipe($(card, '.todo-sb-scroll')!, [200, 100], [190, 220]);
    await settle([card]);
    expect(shown(card)).toBe('all');
  });

  it('never switches Today to Lists either: that takes the tabs', async () => {
    const card = await mount({ ...TABS, sidebar_mode: 'today' });
    await measure(card, 600);
    expect($(card, '.todo-sb')!.classList.contains('swipe-modes')).toBe(false);
    swipe($(card, '.todo-sb-scroll')!, [240, 100], [170, 104]);
    swipe($(card, '.todo-sb-scroll')!, [170, 100], [240, 104]);
    await settle([card]);
    expect(mode(card)).toBe('today');
  });

  it('switches Today and Lists as before where list swiping is off, the bar kept', async () => {
    const card = await mount({ ...TABS, sidebar_list_swipe: false });
    await measure(card);
    expect($(card, '.todo-sb')!.classList.contains('swipe-modes')).toBe(true);
    expect($(card, '.todo-sb')!.classList.contains('swipe-lists')).toBe(false);
    swipe($(card, '.todo-sb-scroll')!, [100, 100], [170, 105]);
    await settle([card]);
    expect(mode(card)).toBe('today');
  });
});
