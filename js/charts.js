'use strict';
/* কোনো লাইব্রেরি ছাড়া SVG চার্ট; data-tip থাকলে টুলটিপ দেখায় */
const SLICE_COLORS = ['#2f55d4','#ea7317','#0f9d8a','#c2449a','#7c5cd6','#b58900','#d64545','#3b8fc4','#8a94a8'];

function niceMax(v){
  if (v <= 0) return 100;
  const p = 10 ** Math.floor(Math.log10(v));
  return [1,2,2.5,5,10].map(m => m*p).find(m => m >= v);
}

/* series: [{name, cls, values[]}] */
function barChart(labels, series){
  const max0 = Math.max(0, ...series.flatMap(s => s.values));
  if (!max0) return `<p class="empty">${t('empty')}</p>`;
  const W = 640, H = 250, L = 58, B = 26, T = 8, max = niceMax(max0);
  const plotW = W - L - 6, plotH = H - T - B, step = plotW / labels.length;
  const bw = Math.min(22, step * .8 / series.length), every = Math.ceil(labels.length / 12);
  let out = '';
  for (let i = 0; i <= 4; i++) {
    const y = T + plotH - plotH * i / 4;
    out += `<line class="grid" x1="${L}" x2="${W-6}" y1="${y}" y2="${y}"/><text x="${L-6}" y="${y+4}" text-anchor="end">${compact(max*i/4)}</text>`;
  }
  labels.forEach((label, i) => {
    const x0 = L + step * i + (step - bw * series.length) / 2;
    series.forEach((s, j) => {
      const v = s.values[i], h = v ? Math.max(2, v / max * plotH) : 0;
      if (h) out += `<rect class="bar ${s.cls}" x="${x0 + bw*j}" y="${T+plotH-h}" width="${Math.max(2,bw-2)}" height="${h}" rx="3" data-tip="${esc(label)} · ${esc(s.name)}: ${money(v)}"/>`;
    });
    if (i % every === 0) out += `<text x="${L + step*i + step/2}" y="${H-8}" text-anchor="middle">${esc(label)}</text>`;
  });
  const legend = series.map(s => `<span><i class="${s.cls}"></i>${esc(s.name)}</span>`).join('');
  return `<div class="legend">${legend}</div><div class="chart-scroll"><svg class="chart" viewBox="0 0 ${W} ${H}" role="img">${out}</svg></div>`;
}

/* items: [{label, value}] বড় থেকে ছোট ক্রমে */
function donutChart(items){
  if (!items.length) return `<p class="empty">${t('empty')}</p>`;
  if (items.length > 9) items = [...items.slice(0,8), {label:catRest(), value:sum(items.slice(8), i => i.value)}];
  const total = sum(items, i => i.value), R = 70, C = 2 * Math.PI * R;
  let offset = 0;
  const arcs = items.map((it, i) => {
    const len = it.value / total * C;
    const arc = `<circle class="arc" r="${R}" cx="90" cy="90" fill="none" stroke="${SLICE_COLORS[i]}" stroke-width="28" stroke-dasharray="${len} ${C-len}" stroke-dashoffset="${-offset}" transform="rotate(-90 90 90)" data-tip="${esc(it.label)}: ${money(it.value)}"/>`;
    offset += len;
    return arc;
  }).join('');
  const rows = items.map((it, i) => `<li><i style="background:${SLICE_COLORS[i]}"></i><span>${esc(it.label)}</span><b>${money(it.value)}</b><small>${num(Math.round(it.value/total*100))}%</small></li>`).join('');
  return `<div class="donut"><svg viewBox="0 0 180 180" role="img">${arcs}<text x="90" y="86" text-anchor="middle" class="mid-label">${t('total')}</text><text x="90" y="106" text-anchor="middle" class="mid-value">${compact(total)}</text></svg><ul>${rows}</ul></div>`;
}
const catRest = () => S.settings.lang === 'bn' ? 'বাকি সব' : 'All others';
