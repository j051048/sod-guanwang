import { useLayoutEffect, useRef, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import * as Dialog from '@radix-ui/react-dialog';
import { Command } from 'cmdk';
import { animate } from 'motion/mini';
// Astro inlines regular CSS imports into every route. Keep these rules with
// the deferred component instead, including on static routes without React.
import guideStyles from './site-guide.css?inline';

import { entries, match, sections, type Chapter } from './guide-index';

function Plate({ chapter }: { chapter: Chapter }) {
  const photo = useRef<HTMLImageElement>(null);
  const [title,,image,,description] = chapter;
  const [wide, setWide] = useState(() => matchMedia('(min-width:721px)').matches);
  useLayoutEffect(() => {
    const media = matchMedia('(min-width:721px)');
    const sync = () => setWide(media.matches);
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);
  useLayoutEffect(() => {
    const el = photo.current!;
    if (!wide) return;
    // Let the cursor travel across the list without queuing every photo.
    let alive = true;
    const timer = setTimeout(async () => {
      const src = '/media/' + image + '.avif';
      if (el.getAttribute('src') === src) return;
      const next = new Image();
      next.src = src;
      try { await next.decode(); } catch { return; }
      if (!alive) return;
      el.src = src;
      el.style.objectPosition = image.startsWith('forest') ? '66% 66%' : 'center';
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        animate(el, { opacity: [.55, 1], transform: ['scale(1.07)', 'scale(1)'] },
          { duration: .48, ease: [.22, 1, .36, 1] });
      }
    }, el.hasAttribute('src') ? 95 : 0);
    return () => { alive = false; clearTimeout(timer); };
  }, [image, wide]);
  return <figure className="guide-plate" aria-hidden="true">
    <img ref={photo} alt=""/>
    <span lang="en">SHENGGUOMEI</span>
    <figcaption><strong>{title}</strong>{description}</figcaption>
  </figure>;
}

function Guide({ trigger }: { trigger: HTMLButtonElement }) {
  const [open, setOpen] = useState(true);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(entries[0][0]);
  const field = useRef<HTMLInputElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const go = useRef('');
  const chapter = entries.find(item => item[0] === active);
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!open || !viewport) return;
    const sync = () => {
      panel.current?.style.setProperty('--visible', viewport.height + 'px');
      panel.current?.style.setProperty('--offset', viewport.offsetTop + 'px');
    };
    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    return () => {
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
    };
  }, [open]);
  return <Dialog.Root open={open} onOpenChange={setOpen}>
    <Dialog.Portal>
      <style>{guideStyles}</style>
      <Dialog.Overlay className="guide-shade"/>
      <Dialog.Content className="guide-panel" ref={panel} aria-describedby={undefined}
        onOpenAutoFocus={e => { e.preventDefault(); field.current?.focus({preventScroll:true}); }}
        onCloseAutoFocus={e => {
          e.preventDefault();
          if (!go.current) { trigger.focus({preventScroll:true}); return; }
          const url = new URL(go.current, location.href);
          if (url.href === location.href) {
            (document.getElementById(url.hash.slice(1) || 'top'))?.scrollIntoView();
          } else location.assign(url);
        }}>
        <Plate chapter={chapter || entries[0]} />
        <div className="guide-content">
          <div className="guide-top">
            <Dialog.Title>站内导览</Dialog.Title>
            <Dialog.Close aria-label="关闭导览"><svg width="22" height="22" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.55" aria-hidden="true"><path d="m5 5 14 14M5 19 19 5"/></svg></Dialog.Close>
          </div>
          <Command label="站内导览" value={active} onValueChange={setActive} loop filter={match}>
            <div className="guide-query">
              <svg viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" strokeWidth="1.6" fill="none" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
              <Command.Input ref={field} value={query} onValueChange={setQuery} placeholder="搜索原料、检测报告、商务合作…" enterKeyHint="go" autoComplete="off"/>
              {query && <button type="button" className="guide-clear" onClick={()=>{
                setQuery('');
                field.current?.focus({preventScroll:true});
              }}>清空</button>}
            </div>
            <Command.List aria-label="匹配的章节">
              <Command.Empty>没有找到相关章节。试试「刺梨」或「检测」。</Command.Empty>
              {sections.map(([heading, items]) => <Command.Group key={heading} heading={heading}>
                {items.map(item => {
                  const [title, href,,keywords] = item;
                  return <Command.Item key={href} value={title} keywords={[keywords]}
                    onSelect={() => { go.current = href; setOpen(false); }}>
                    <small aria-hidden="true">{String(entries.indexOf(item)+1).padStart(2,'0')}</small>
                    {title}<span aria-hidden="true">↗</span>
                  </Command.Item>;
                })}
              </Command.Group>)}
            </Command.List>
          </Command>
          <div className="guide-keys" aria-hidden="true">↑ ↓　选择　　 ↵　前往　　 Esc　关闭</div>
        </div>
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>;
}

let root: Root | undefined;
let count = 0;
export function showGuide(trigger: HTMLButtonElement) {
  root ??= createRoot(document.body.appendChild(document.createElement('div')));
  root.render(<Guide key={++count} trigger={trigger}/>);
}
