// A short ink bloom that starts at the actual point of contact.
// Only transform and opacity animate; the node removes itself when finished.
const TARGETS = '.explore,.cta,.head-contact';
const DURATION = 640;
const motion = matchMedia('(prefers-reduced-motion: reduce)');

function inkTone(button: HTMLElement) {
  const channels = (getComputedStyle(button).color.match(/[\d.]+/g) || []).map(Number);
  const luminance = channels.length >= 3
    ? channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722
    : 0;
  // Text is light on plum/photo surfaces; use warm paper ink instead of plum.
  return luminance > 140 ? '248 242 220' : '49 24 63';
}

function bloom(button: HTMLElement, clientX: number, clientY: number) {
  if (motion.matches || typeof Element.prototype.animate !== 'function') return;
  button.querySelector(':scope > .fx-ink')?.remove();
  const box = button.getBoundingClientRect();
  const size = Math.max(box.width, box.height) * 2.25;
  const ink = document.createElement('span');
  ink.className = 'fx-ink';
  ink.setAttribute('aria-hidden', 'true');
  ink.style.setProperty('--fx-ink-rgb', inkTone(button));
  ink.style.width = ink.style.height = `${size}px`;
  ink.style.left = `${clientX - box.left - size / 2}px`;
  ink.style.top = `${clientY - box.top - size / 2}px`;
  button.append(ink);
  const animation = ink.animate([
    { transform: 'scale(.06)', opacity: .95, offset: 0 },
    { transform: 'scale(.32)', opacity: .92, offset: .12 },
    { transform: 'scale(.62)', opacity: .8, offset: .35 },
    { transform: 'scale(.88)', opacity: .42, offset: .62 },
    { transform: 'scale(1)', opacity: 0, offset: 1 }
  ], { duration: DURATION, easing: 'linear' });
  const remove = () => ink.remove();
  animation.onfinish = remove;
  animation.oncancel = remove;
}

export function pressBloom() {
  document.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    const button = (event.target as Element | null)?.closest?.(TARGETS) as HTMLElement | null;
    if (button) bloom(button, event.clientX, event.clientY);
  }, { passive: true });
  document.addEventListener('click', (event) => {
    if (event.detail !== 0) return;
    const button = (event.target as Element | null)?.closest?.(TARGETS) as HTMLElement | null;
    if (!button) return;
    const box = button.getBoundingClientRect();
    bloom(button, box.left + box.width / 2, box.top + box.height / 2);
  }, { passive: true });
}
