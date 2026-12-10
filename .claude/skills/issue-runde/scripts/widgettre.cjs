#!/usr/bin/env node
// Tegner widget-trær som HTML, med SwiftUI-reglene tilnærmet i CSS (stabler, Spacer, frame,
// padding, bakgrunn, tekst og noen SF Symbols). Til bilder av en widget i review-guiden, når
// widgeten ikke kan vises i nettleseren. Skrift og avstander er tilnærmet: si det i guiden.
//
//   node widgettre.cjs <trær.json> <ut.html> <id,id,...> [--figur]
//
// <trær.json> er en liste med { id, title, family, scheme, tree }, der family er systemSmall eller
// systemMedium og scheme light eller dark. tree er det layouten gir (se «Widgeter» i
// references/testing.md): { type, props, children }, med props uten funksjoner og children, og
// modifikatorene som { name, args }. Infinity blir null i JSON, og leses som «fyll plassen».
//
// Uten --figur: én rad per id med tittel, lys og mørk ved siden av hverandre. Med --figur: alle
// id-ene i én vegg per fargemodus, lys over mørk, uten titler (til ett bilde i guiden).
// Ta bildet med Playwright av elementet #board.
const fs = require('fs');
const [, , treesPath, outPath, idList] = process.argv;
const trees = JSON.parse(fs.readFileSync(treesPath, 'utf8'));
const ids = idList.split(',');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const weight = { bold: 700, semibold: 600, medium: 500, regular: 400 };
const mods = (node) => node.props.modifiers ?? [];
const mod = (node, name) => mods(node).find((m) => m.name === name)?.args;

function symbol(name, size, color) {
  const s = Math.round(size * 1.08);
  const stroke = `stroke="${color}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
  if (name === 'checkmark')
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" ${stroke} stroke-width="3"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`;
  if (name === 'checkmark.circle.fill')
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10.5" fill="${color}"/><path d="M7.5 12.3l3 3 6-6.3" stroke="#fff" stroke-width="2.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  if (name === 'plus.circle')
    return `<svg width="${s}" height="${s}" viewBox="0 0 24 24" ${stroke} stroke-width="1.7"><circle cx="12" cy="12" r="10"/><path d="M12 7.5v9M7.5 12h9"/></svg>`;
  return `<span style="color:${color}">[${esc(name)}]</span>`;
}

function render(node, parentAxis) {
  if (typeof node === 'string' || typeof node === 'number') return esc(node);
  if (!node || typeof node !== 'object') return '';
  const css = [];
  const attrs = [];
  const { type, props } = node;
  const kids = node.children ?? [];
  let axis = null;

  if (type === 'VStack' || type === 'HStack') {
    axis = type === 'VStack' ? 'column' : 'row';
    css.push('display:flex', `flex-direction:${axis}`, `gap:${props.spacing ?? 8}px`);
    const a = props.alignment ?? 'center';
    const map = { leading: 'flex-start', center: 'center', trailing: 'flex-end', firstTextBaseline: 'baseline', top: 'flex-start', bottom: 'flex-end' };
    css.push(`align-items:${map[a] ?? 'center'}`);
    // En Spacer i stabelen gjør at den fyller hele plassen langs aksen sin, som i SwiftUI.
    if (kids.some((k) => k && k.type === 'Spacer')) css.push(axis === parentAxis ? 'flex:1 1 0' : 'align-self:stretch');
  } else if (type === 'Spacer') {
    css.push('flex:1 1 0', 'min-width:0', 'min-height:0');
  } else if (type === 'Text') {
    css.push('line-height:1.2', 'white-space:normal', 'overflow-wrap:anywhere');
  } else if (type === 'Button' || type === 'Link') {
    css.push('display:flex', 'flex-direction:column', 'align-self:stretch');
    axis = 'column';
  } else if (type === 'ProgressView') {
    const tint = mod(node, 'tint')?.[0] ?? '#007AFF';
    const v = Math.max(0, Math.min(1, props.value ?? 0));
    css.push('align-self:stretch', 'height:4px', 'border-radius:2px', 'background:rgba(120,120,128,0.2)', 'overflow:hidden', 'margin:3px 0');
    return `<div style="${css.join(';')}"><div style="height:4px;width:${(v * 100).toFixed(1)}%;background:${tint};border-radius:2px"></div></div>`;
  } else if (type === 'Image') {
    return `<span style="display:inline-flex;flex:none" aria-label="${esc(mod(node, 'accessibilityLabel')?.[0] ?? '')}">${symbol(props.systemName, props.size ?? 17, props.color ?? 'currentColor')}</span>`;
  }

  let frameAlign = null;
  for (const m of mods(node)) {
    const a = m.args;
    switch (m.name) {
      case 'font':
        css.push(`font-size:${a[0].size}px`, `font-weight:${weight[a[0].weight] ?? 400}`);
        break;
      case 'foregroundStyle':
        css.push(`color:${a[0]}`);
        break;
      case 'kerning':
        css.push(`letter-spacing:${a[0]}px`);
        break;
      case 'monospacedDigit':
        css.push('font-variant-numeric:tabular-nums');
        break;
      case 'lineLimit':
        css.push('display:-webkit-box', `-webkit-line-clamp:${a[0]}`, '-webkit-box-orient:vertical', 'overflow:hidden');
        break;
      case 'padding': {
        const p = a[0] ?? {};
        css.push(`padding:${p.top ?? 0}px ${p.trailing ?? 0}px ${p.bottom ?? 0}px ${p.leading ?? 0}px`);
        break;
      }
      case 'background':
        css.push(`background:${a[0]}`);
        break;
      case 'clipShape':
        css.push(`border-radius:${a[1] ?? 0}px`, 'overflow:hidden');
        break;
      case 'accessibilityLabel':
        attrs.push(`aria-label="${esc(a[0])}"`);
        break;
      case 'frame': {
        const f = a[0] ?? {};
        css.push('box-sizing:border-box');
        if (f.minWidth != null) css.push(`min-width:${f.minWidth}px`);
        if (f.maxWidth != null) css.push(`max-width:${f.maxWidth}px`);
        if (f.minWidth != null && f.minWidth === f.maxWidth) css.push(`width:${f.minWidth}px`, 'flex:none');
        if (f.minHeight != null) css.push(`min-height:${f.minHeight}px`);
        // `null` er Infinity (JSON): fyll i den retningen.
        if ('maxWidth' in f && f.maxWidth == null) css.push(parentAxis === 'row' ? 'flex:1 1 0' : 'align-self:stretch', 'min-width:0');
        if ('maxHeight' in f && f.maxHeight == null) css.push(parentAxis === 'column' ? 'flex:1 1 0' : 'align-self:stretch', 'min-height:0');
        frameAlign = f.alignment ?? 'center';
        break;
      }
      default:
        break;
    }
  }
  // Innholdet i en frame som er større enn det: plassert etter `alignment`.
  if (frameAlign && axis) {
    const vertical = /^top/.test(frameAlign) ? 'flex-start' : /^bottom/.test(frameAlign) ? 'flex-end' : 'center';
    if (axis === 'column') css.push(`justify-content:${vertical}`);
  }
  if (frameAlign && type === 'Text' && /leading/i.test(frameAlign)) css.push('text-align:left');

  const inner = kids.map((k) => render(k, axis)).join('');
  return `<div style="${css.join(';')}" ${attrs.join(' ')}>${inner}</div>`;
}

const SIZES = { systemSmall: [170, 170], systemMedium: [364, 170] };
const WALL = { light: '#E4DED4', dark: '#2C2B31' };
const LABEL = { light: '#4A463F', dark: '#D6D4DC' };

function widget(entry) {
  const [w, h] = SIZES[entry.family];
  const bg = mod(entry.tree, 'containerBackground')?.[0] ?? '#fff';
  return `<div style="width:${w}px;height:${h}px;box-sizing:border-box;border-radius:22px;padding:16px;background:${bg};display:flex;flex-direction:column;flex:none;box-shadow:0 1px 2px rgba(0,0,0,.08)">${render(entry.tree, 'column')}</div>`;
}

const figure = process.argv.includes('--figur');
let body;
if (figure) {
  body = ['light', 'dark']
    .map((scheme) => {
      const ws = ids.flatMap((id) => trees.filter((e) => e.id === id && e.scheme === scheme)).map(widget).join('');
      return `<div style="background:${WALL[scheme]};padding:18px;display:flex;gap:18px;align-items:flex-start">${ws}</div>`;
    })
    .join('');
  body = `<main id="board" style="display:inline-flex;flex-direction:column">${body}</main>`;
} else {
  const rows = ids.map((id) => {
    const entries = trees.filter((t) => t.id === id);
    const title = entries[0]?.title ?? id;
    const bySchema = ['light', 'dark'].map((scheme) => {
      const ws = entries.filter((e) => e.scheme === scheme).map(widget).join('');
      return `<div style="background:${WALL[scheme]};border-radius:24px;padding:18px;display:flex;gap:18px;align-items:flex-start">${ws}</div>`;
    });
    return `<section style="display:flex;flex-direction:column;gap:10px"><h2 style="margin:0;font-size:15px;font-weight:700;color:#1C1C1E">${esc(title)}</h2><div style="display:flex;gap:16px;flex-wrap:wrap">${bySchema.join('')}</div></section>`;
  });
  body = `<main id="board" style="display:inline-flex;flex-direction:column;gap:22px;padding:24px">${rows.join('')}</main>`;
}

fs.writeFileSync(
  outPath,
  `<!doctype html><html lang="nb"><head><meta charset="utf-8"><style>body{margin:0;font-family:-apple-system,BlinkMacSystemFont,'SF Pro Text',Inter,system-ui,sans-serif;background:#F6F4EF}</style></head><body>${body}</body></html>`
);
