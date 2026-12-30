import { entries, match, sections } from './guide-index';
import css from './pocket-index.css?inline';

// The native sheet and cmdk share the same chapter records and search rules.
// Keep DOM order stable while the query changes. There are only 21 options.
export function mountIndex(dialog: HTMLDialogElement, input: HTMLInputElement, submitted: boolean) {
  const list = dialog.querySelector<HTMLElement>('[role=listbox]')!;
  const status = dialog.querySelector<HTMLElement>('[role=status]')!;
  const style = document.createElement('style');
  style.textContent = css;
  dialog.append(style);
  const groups = sections.map(([heading, chapters]) => {
    const group = document.createElement('div');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', heading);
    const title = document.createElement('p');
    title.textContent = heading;
    title.setAttribute('aria-hidden', 'true');
    group.append(title);
    list.append(group);
    const items = chapters.map(chapter => {
      const [name, href,,keywords] = chapter;
      const i = entries.indexOf(chapter);
      const node = document.createElement('a');
      node.href = href;
      node.id = 'guide-entry-' + i;
      node.tabIndex = -1;
      node.setAttribute('role','option');
      node.dataset.index = String(i+1).padStart(2,'0');
      node.setAttribute('aria-label',name);
      node.textContent = name;
      node.onclick = e => { if(!e.ctrlKey && !e.metaKey) dialog.close(); };
      group.append(node);
      return { node, name, keywords };
    });
    return {group, items};
  });
  list.removeAttribute('aria-busy');
  let choices: HTMLAnchorElement[] = [];
  let current: HTMLAnchorElement | undefined;
  function select(node?: HTMLAnchorElement) {
    current?.setAttribute('aria-selected','false');
    current = node;
    if (!node) return input.removeAttribute('aria-activedescendant');
    node.setAttribute('aria-selected','true');
    input.setAttribute('aria-activedescendant',node.id);
  }
  function filter() {
    choices = [];
    for (const {group,items} of groups) {
      const start = choices.length;
      for (const {node,name,keywords} of items) {
        node.hidden = !match(name,input.value,[keywords]);
        if (!node.hidden) choices.push(node);
      }
      group.hidden = start === choices.length;
    }
    status.hidden = choices.length > 0;
    status.textContent = choices.length ? '' : '没有找到相关章节。试试「刺梨」或「检测」。';
    select(choices[0]);
    list.scrollTop = 0;
  }
  input.addEventListener('input', filter);
  input.onkeydown = e => {
    if (e.isComposing || !current || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === 'Enter') { e.preventDefault(); current.click(); return; }
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const i = choices.indexOf(current);
    const next = choices[(i+(e.key === 'ArrowDown' ? 1 : -1)+choices.length) % choices.length];
    select(next);
    next.scrollIntoView({block:'nearest',behavior:'instant'});
  };
  filter();
  if (submitted && input.value) choices[0]?.click();
}
