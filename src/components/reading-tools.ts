import { allowWarmup } from './network';

export function readingTools(header: HTMLElement, menu: HTMLDialogElement) {
  const theme = header.querySelector<HTMLButtonElement>('[data-night]')!;
  const guide = header.querySelector<HTMLButtonElement>('[data-guide]')!;
  const color = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')!;
  const key = 'shengguomei-theme';
  const html = document.documentElement;
  function update(night: boolean) {
    if (night) html.dataset.theme = 'night';
    else delete html.dataset.theme;
    color.content = night ? '#191521' : '#f8f5ef';
    theme.setAttribute('aria-pressed', String(night));
    theme.title = night ? '切换至日间阅读' : '切换至夜间阅读';
  }
  function restore() {
    try { update(localStorage.getItem(key) === 'night'); }
    catch { update(html.dataset.theme === 'night'); }
  }
  restore();
  theme.addEventListener('click', () => {
    const night = html.dataset.theme !== 'night';
    update(night);
    try { localStorage.setItem(key, night ? 'night' : 'day'); } catch {}
  });
  window.addEventListener('storage', e => { if (!e.key || e.key === key) restore(); });
  window.addEventListener('pageshow', e => { if (e.persisted) restore(); });

  // Focus synchronously during the tap, including browsers which require a
  // direct user gesture to present the software keyboard. Keep the same field
  // mounted through loading, composition, orientation and viewport changes.
  const compact = matchMedia('(max-width:720px), (max-width:960px) and (pointer:coarse)');
  async function openPocket() {
    const template = document.querySelector<HTMLTemplateElement>('#pocket-guide')!;
    const dialog = template.content.firstElementChild!.cloneNode(true) as HTMLDialogElement;
    const field = dialog.querySelector('input')!;
    const clear = dialog.querySelector<HTMLButtonElement>('[data-clear]')!;
    const viewport = window.visualViewport;
    const sync = () => {
      if (!viewport || viewport.scale !== 1) return;
      dialog.style.setProperty('--vh', viewport.height + 'px');
      dialog.style.bottom = Math.max(0, innerHeight - viewport.height - viewport.offsetTop) + 'px';
    };
    document.body.append(dialog);
    sync();
    dialog.showModal();
    field.focus({preventScroll:true});
    viewport?.addEventListener('resize', sync);
    viewport?.addEventListener('scroll', sync);
    dialog.addEventListener('close', () => {
      viewport?.removeEventListener('resize', sync);
      viewport?.removeEventListener('scroll', sync);
      dialog.remove();
      if (!modal()) guide.focus({preventScroll:true});
    }, {once:true});
    dialog.querySelector('[data-dismiss]')!.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', e => {
      if (e.target !== dialog) return;
      const r = dialog.getBoundingClientRect();
      if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) dialog.close();
    });
    let submitted = false;
    field.oninput = () => { submitted = false; clear.hidden = !field.value; };
    clear.onclick = () => {
      field.value = '';
      field.dispatchEvent(new Event('input'));
      field.focus({preventScroll:true});
    };
    field.onkeydown = e => { submitted = e.key === 'Enter' && !e.isComposing; };
    try {
      const { mountIndex } = await import('./pocket-guide');
      if (dialog.open) mountIndex(dialog, field, submitted);
    } catch {
      if (dialog.open) { dialog.close(); menu.showModal(); }
    }
  }
  // Keep React and the index off the critical path for all six routes.
  const load = async () => {
    // Astro only injects Fast Refresh on pages with an Astro React island.
    if (import.meta.env.DEV && !('$RefreshReg$' in window)) await import('@vitejs/plugin-react/preamble');
    return import('./SiteGuide');
  };
  const modal = () => document.querySelector('dialog[open],[role=dialog][data-state=open]');
  let request = 0;
  async function openGuide() {
    if (modal() || guide.hasAttribute('aria-busy')) return;
    if (compact.matches) return openPocket();
    const id = ++request;
    guide.setAttribute('aria-busy', 'true');
    try {
      const { showGuide } = await load();
      if (request === id && !modal()) showGuide(guide);
    } catch {
      if (request === id && !modal()) menu.showModal();
    } finally {
      if (id === request) guide.removeAttribute('aria-busy');
    }
  }
  let warm = 0;
  guide.addEventListener('pointerenter', e => {
    if (!compact.matches && e.pointerType === 'mouse' && allowWarmup())
      warm = window.setTimeout(() => void load().catch(() => {}), 125);
  });
  guide.addEventListener('pointerleave', () => clearTimeout(warm));
  guide.addEventListener('pointerdown', () => {
    if (compact.matches) void import('./pocket-guide').catch(() => {});
    else void load().catch(() => {});
  });
  guide.addEventListener('click', openGuide);
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && guide.hasAttribute('aria-busy')) {
      ++request;
      guide.removeAttribute('aria-busy');
    }
    if (e.isComposing || e.defaultPrevented || e.altKey || e.repeat || modal()) return;
    const shortcut = e.ctrlKey || e.metaKey;
    if (shortcut ? e.key.toLowerCase() !== 'k' : e.key !== '/') return;
    if ((e.target as HTMLElement)?.closest?.('input,select,textarea,[contenteditable]')) return;
    e.preventDefault();
    void openGuide();
  });
}
