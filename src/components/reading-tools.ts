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
    if (e.pointerType === 'mouse' && allowWarmup())
      warm = window.setTimeout(() => void load().catch(() => {}), 125);
  });
  guide.addEventListener('pointerleave', () => clearTimeout(warm));
  guide.addEventListener('pointerdown', () => void load().catch(() => {}));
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
