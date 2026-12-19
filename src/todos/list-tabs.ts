/**
 * The sidebar's list bar (`todos.sidebar_list_tabs`): in Lists mode, a row of the shown lists over
 * them, each in its color with its label, or its initial where it has none, and its open count; a
 * press on one shows that list alone, at the sidebar's whole height, and All, where offered, every
 * list as Lists mode does without the bar. A swipe across Lists mode steps through the bar
 * (`todos.sidebar_list_swipe`), Today and Lists then switched by their tabs alone. What a viewer
 * picks is remembered on the device beside the sidebar's mode (`TodoChoice.sidebarList`).
 *
 * Today mode, its count and every other surface read every shown list whatever the bar shows. A
 * card that leaves `sidebar_list_tabs` off never reaches anything here but {@link listTabsOn}.
 */

import type { TemplateResult } from 'lit';

import { ICON_ALL } from './icons';
import type { ListModel } from './model';
import type { Session } from './session';
import { countText } from './text';
import type * as Types from '../config/types';

/** The bar's All, which shows every shown list. */
export const ALL_LISTS = 'all';

/** The members of the `todos:` block the bar reads. */
type TabOptions = Pick<
  Types.ResolvedTodosConfig,
  'sidebar_list_tabs' | 'sidebar_list_tabs_all' | 'sidebar_list_swipe' | 'sidebar_list_default'
>;

/**
 * Whether Lists mode draws the bar: turned on, with two lists or more shown, since one list alone
 * has nothing to pick between.
 *
 * @param todos - The `todos:` block, resolved
 * @param lists - The shown lists
 * @returns Whether it does
 */
export function listTabsOn(todos: TabOptions, lists: readonly ListModel[]): boolean {
  return todos.sidebar_list_tabs && lists.length > 1;
}

/**
 * The bar's tabs in order: All first where offered, then each shown list.
 *
 * @param todos - The `todos:` block, resolved
 * @param lists - The shown lists
 * @returns Each tab's key
 */
export function tabKeys(todos: TabOptions, lists: readonly ListModel[]): string[] {
  const ids = lists.map((list) => list.id);
  return todos.sidebar_list_tabs_all ? [ALL_LISTS, ...ids] : ids;
}

/**
 * The tab the bar shows: the one wanted where the bar has it, else the author's default where it
 * has that, else its first, which is All where offered.
 *
 * @param keys - The bar's tabs
 * @param wanted - What a viewer picked, if anything
 * @param fallback - The author's `sidebar_list_default`
 * @returns The tab's key
 */
export function resolveTab(
  keys: readonly string[],
  wanted: string | undefined,
  fallback: string,
): string {
  if (wanted !== undefined && keys.includes(wanted)) return wanted;
  return keys.includes(fallback) ? fallback : keys[0];
}

/**
 * The tab a step from another lands on, never past either end.
 *
 * @param keys - The bar's tabs
 * @param from - The tab shown
 * @param step - 1 for the next, -1 for the one before
 * @returns The tab's key, or undefined at an end
 */
export function stepTab(keys: readonly string[], from: string, step: -1 | 1): string | undefined {
  const at = keys.indexOf(from);
  return at < 0 ? undefined : keys[at + step];
}

/**
 * The lists Lists mode draws under a tab: every shown list under All, else the one it names.
 *
 * @param lists - The shown lists
 * @param tab - The tab shown
 * @returns The lists
 */
export function listsUnder(lists: readonly ListModel[], tab: string): ListModel[] {
  return tab === ALL_LISTS ? [...lists] : lists.filter((list) => list.id === tab);
}

/** Where a swipe across the bar's lists started. */
export interface ListSwipe {
  readonly x: number;
  readonly y: number;
}

/**
 * Whether a gesture can no longer be a swipe across the lists: past the touch slop, it moves more
 * up or down than across, so the list scrolls instead.
 *
 * @param start - Where it started
 * @param x - Where it is across
 * @param y - Where it is down
 * @param slop - How far a finger moves before it means anything
 * @param ratio - How much more across than down a swipe moves
 * @returns Whether it can no longer be one
 */
export function swipeAbandoned(
  start: ListSwipe,
  x: number,
  y: number,
  slop: number,
  ratio: number,
): boolean {
  const across = Math.abs(x - start.x);
  const down = Math.abs(y - start.y);
  return Math.hypot(across, down) > slop && across < ratio * down;
}

/**
 * The step a released swipe takes through the bar, by the calendar pager's thresholds: toward the
 * next tab for a swipe toward the inline start, the one before for one toward the inline end, so
 * the next list arrives from the side it sits on, in either direction.
 *
 * @param start - Where it started
 * @param x - Where it ended across
 * @param y - Where it ended down
 * @param distance - How far across a swipe must go
 * @param ratio - How much more across than down it must go
 * @param rtl - Whether the bar runs right to left
 * @returns The step, or 0 for none
 */
export function swipeStep(
  start: ListSwipe,
  x: number,
  y: number,
  distance: number,
  ratio: number,
  rtl: boolean,
): -1 | 0 | 1 {
  const across = x - start.x;
  if (Math.abs(across) < distance || Math.abs(across) < ratio * Math.abs(y - start.y)) return 0;
  return across < 0 !== rtl ? 1 : -1;
}

/**
 * The bar: All, where offered, then each shown list, each a 44px target at least: a disc filled
 * with its color holding its mark, its open count at the disc's corner and its name under it, the
 * shown one pressed.
 *
 * @param session - The host's session
 * @param lists - The shown lists
 * @param keys - The bar's tabs
 * @param shown - The tab shown
 * @param choose - What a press on a tab does
 * @returns The bar
 */
export function renderListTabs(
  session: Session,
  lists: readonly ListModel[],
  keys: readonly string[],
  shown: string,
  choose: (key: string, tab: HTMLElement) => void,
): TemplateResult {
  const { html, nothing, repeat } = session.kit.lit;
  const s = session.strings();
  const language = session.host.language();
  const open = (list: ListModel) => (list.available ? list.openCount : 0);
  const badge = (count: number, overdue: boolean) =>
    count
      ? html`<span class=${`todo-sb-tab-count${overdue ? ' todo-sb-tab-overdue' : ''}`}
          >${count}</span
        >`
      : nothing;
  const tab = (key: string) => {
    const list = lists.find((each) => each.id === key);
    const count = list ? open(list) : lists.reduce((sum, each) => sum + open(each), 0);
    const overdue = list
      ? list.overdueCount > 0
      : lists.some((each) => each.available && each.overdueCount > 0);
    const name = list?.name ?? s.all;
    const label = list ? session.label(list) : nothing;
    const icon = !list
      ? html`<svg class="todo-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d=${ICON_ALL}></path>
        </svg>`
      : label === nothing
        ? html`<span class="todo-sb-tab-initial" aria-hidden="true"
            >${[...list.name.trim()][0]?.toLocaleUpperCase(language) ?? ''}</span
          >`
        : html`<span class="todo-head-label">${label}</span>`;
    return html`<button
      type="button"
      class=${`todo-sb-tab${list ? '' : ' todo-sb-tab-all'}`}
      data-tab=${key}
      style=${list ? `--calendar-card-todo-ring:${list.color}` : nothing}
      aria-pressed=${key === shown ? 'true' : 'false'}
      aria-label=${session.inDirection(`${name}, ${countText(s.todoCount, language, count)}`)}
      title=${name}
      @click=${(ev: MouseEvent) => choose(key, ev.currentTarget as HTMLElement)}
    >
      <span class="todo-sb-tab-icon">${icon}${badge(count, overdue)}</span
      ><span class="todo-sb-tab-name" dir="auto">${name}</span>
    </button>`;
  };
  return html`<div class="todo-sb-tabs" role="group" aria-label=${s.lists}>
    ${repeat(keys, (key) => key, tab)}
  </div>`;
}
