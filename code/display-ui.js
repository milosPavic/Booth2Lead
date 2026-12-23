'use strict';
// Shared by the editor, the interactive kiosk and the passive TV window.
let icons;
const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const icon = (name, size = 19) =>
  `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[{ scan: 'scan-line', chart: 'chart-no-axes-column', bag: 'shopping-bag' }[name] || name] || ''}</svg>`;
const titleFor = (s) =>
  s.company
    .split(/\s+/)
    .slice(0, 2)
    .map((t) => t[0])
    .join('')
    .toUpperCase();
function useFonts(doc, b, stacks) {
  let style = doc.getElementById('b2l-fonts');
  if (!style) {
    style = doc.createElement('style');
    style.id = 'b2l-fonts';
    doc.head.append(style);
  }
  const definitions = b.customFonts
    .map((f) => {
      stacks[f.id] = `"${f.id}", Inter, Arial, sans-serif`;
      const link = new URL(f.src, document.baseURI).href;
      return `@font-face{font-family:"${f.id}";src:url("${link}");font-display:swap;font-weight:100 900}`;
    })
    .join('\n');
  if (style.textContent !== definitions) style.textContent = definitions;
}
function luminance(color) {
  const [r, g, b] = color.match(/[a-f\d]{2}/gi).map((hex) => {
    const v = parseInt(hex, 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const onColor = (color) => (luminance(color) > 0.179 ? '#000000' : '#ffffff');
function contrast(a, b) {
  const x = luminance(a),
    y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}
function paintBrand(el, b) {
  el.dataset.look = b.layout;
  el.style.setProperty('--photoBrightness', 100 - b.backgroundDim + '%');
  const stacks = {
    inter: 'Inter, Arial, sans-serif',
    georgia: 'Georgia, "Times New Roman", serif',
    trebuchet: '"Trebuchet MS", Arial, sans-serif',
    arial: 'Arial, sans-serif',
  };
  useFonts(el.ownerDocument, b, stacks);
  for (const name of ['headingFont', 'subtitleFont', 'bodyFont'])
    el.style.setProperty('--' + name, stacks[b[name]] || stacks.inter);
  for (const name of ['background', 'ink', 'button', 'accent']) el.style.setProperty('--' + name, b[name]);
  el.style.setProperty('--buttonInk', onColor(b.button));
  el.style.setProperty('--outlineColor', contrast(b.button, b.background) >= 3 ? b.button : b.ink);
  el.style.setProperty('--accentInk', onColor(b.accent));
  el.style.setProperty('--detail', contrast(b.accent, b.background) >= 3 ? b.accent : b.ink);
}
function signature(s, b) {
  return b.logo
    ? `<img class="exhibitorLogo" src="${esc(b.logo)}" alt="${esc(s.company)}">`
    : `<span class="kbadge">${esc(titleFor(s))}</span><strong>${esc(s.company)}</strong>`;
}
