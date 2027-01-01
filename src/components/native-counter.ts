// The cover's 01–03 index is just two decimal wheels. Building the ten glyphs
// once avoids loading a number-animation runtime for a single interaction.
const clamp = (value: number) => Math.max(0, Math.min(99, Math.trunc(value)));

export function odometer(element: HTMLElement, initialValue: number) {
  let value = clamp(initialValue);
  const digits: HTMLElement[] = [];
  const fragment = document.createDocumentFragment();
  for (let place = 0; place < 2; place++) {
    const slot = document.createElement('span');
    slot.className = 'odo';
    const roll = document.createElement('span');
    roll.className = 'odo__roll';
    for (let digit = 0; digit <= 9; digit++) {
      const glyph = document.createElement('span');
      glyph.className = 'odo__digit';
      glyph.textContent = String(digit);
      roll.append(glyph);
    }
    slot.append(roll);
    fragment.append(slot);
    digits.push(roll);
  }
  element.replaceChildren(fragment);
  element.dataset.value = String(value).padStart(2, '0');
  const place = (animate: boolean) => {
    digits[0].style.transition = animate ? '' : 'none';
    digits[1].style.transition = animate ? '' : 'none';
    digits[0].style.transform = `translate3d(0,${-Math.floor(value / 10)}em,0)`;
    digits[1].style.transform = `translate3d(0,${-(value % 10)}em,0)`;
  };
  place(false);
  // Re-enable the CSS transition only after the initial position has painted.
  requestAnimationFrame(() => {
    digits[0].style.removeProperty('transition');
    digits[1].style.removeProperty('transition');
  });
  return {
    update(next: number, _direction?: number) {
      value = clamp(next);
      element.dataset.value = String(value).padStart(2, '0');
      place(true);
    },
    enable() {}
  };
}
