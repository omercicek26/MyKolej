/* AfetAğı Lab — SVG grafik bileşenleri */
(function () {
  const AA = (window.AA = window.AA || {});
  const NS = 'http://www.w3.org/2000/svg';
  AA.SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#6a4ce2', '#ee7fac'];
  AA.OK = '#1a9b4b'; AA.BAD = '#d93b3b';

  let tip;
  function tooltip() {
    if (!tip) { tip = document.createElement('div'); tip.className = 'viz-tip'; document.body.appendChild(tip); }
    return tip;
  }
  function showTip(ev, html) {
    const t = tooltip(); t.innerHTML = html; t.style.display = 'block';
    const x = ev.clientX + 14, y = ev.clientY + 14;
    t.style.left = Math.min(x, window.innerWidth - t.offsetWidth - 8) + 'px';
    t.style.top = Math.min(y, window.innerHeight - t.offsetHeight - 8) + 'px';
  }
  function hideTip() { if (tip) tip.style.display = 'none'; }
  AA.showTip = showTip; AA.hideTip = hideTip;

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function text(parent, x, y, s, cls, anchor) {
    const t = el('text', { x: x, y: y, class: cls || 'ax', 'text-anchor': anchor || 'start' }, parent);
    t.textContent = s; return t;
  }
  function niceMax(v) {
    if (v <= 0) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(v)));
    const n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
  }
  const fmt = function (v, d) { return v == null || isNaN(v) ? '—' : Number(v).toLocaleString('tr-TR', { maximumFractionDigits: d == null ? 1 : d }); };
  AA.fmt = fmt;

  function frame(host, W, H, m) {
    host.innerHTML = '';
    const svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, class: 'viz', role: 'img' }, host);
    svg.addEventListener('mouseleave', hideTip);
    return { svg: svg, x0: m.l, y0: m.t, w: W - m.l - m.r, h: H - m.t - m.b };
  }
  function legend(host, series) {
    if (series.length < 2) return;
    const d = document.createElement('div'); d.className = 'viz-legend';
    series.forEach(function (s) {
      const i = document.createElement('span');
      i.innerHTML = '<i style="background:' + s.color + '"></i>' + s.name;
      d.appendChild(i);
    });
    host.insertBefore(d, host.firstChild);
  }
  function yAxis(f, min, max, ticks, unit, label) {
    for (let i = 0; i <= ticks; i++) {
      const v = min + ((max - min) * i) / ticks;
      const y = f.y0 + f.h - (f.h * i) / ticks;
      el('line', { x1: f.x0, x2: f.x0 + f.w, y1: y, y2: y, class: i === 0 ? 'base' : 'grid' }, f.svg);
      text(f.svg, f.x0 - 8, y + 4, fmt(v, 0) + (unit || ''), 'ax', 'end');
    }
    if (label) {
      const t = text(f.svg, 14, f.y0 + f.h / 2, label, 'axl', 'middle');
      t.setAttribute('transform', 'rotate(-90 14 ' + (f.y0 + f.h / 2) + ')');
    }
  }

  // Gruplanmış çubuk grafik
  AA.barChart = function (host, o) {
    const W = o.width || 720, H = o.height || 300;
    const f = frame(host, W, H, { l: 64, r: 16, t: 16, b: 44 });
    const all = []; o.series.forEach(function (s) { s.values.forEach(function (v) { if (v != null) all.push(v); }); });
    const max = o.max || niceMax(Math.max.apply(null, all.concat([0])) * 1.05);
    yAxis(f, 0, max, 4, o.unit, o.yLabel);
    const nC = o.categories.length, nS = o.series.length;
    const gw = f.w / nC, pad = Math.min(28, gw * 0.18);
    const bw = Math.min(56, Math.max(4, (gw - 2 * pad - (nS - 1) * 2) / nS));
    const used = nS * bw + (nS - 1) * 2;
    o.categories.forEach(function (c, ci) {
      const gx = f.x0 + ci * gw + (gw - used) / 2;
      text(f.svg, f.x0 + ci * gw + gw / 2, f.y0 + f.h + 20, c, 'ax', 'middle');
      o.series.forEach(function (s, si) {
        const v = s.values[ci]; if (v == null) return;
        const bh = (f.h * v) / max, x = gx + si * (bw + 2), y = f.y0 + f.h - bh;
        const r = Math.min(4, bw / 2, bh);
        const p = 'M' + x + ',' + (f.y0 + f.h) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y + 'H' + (x + bw - r) + 'Q' + (x + bw) + ',' + y + ' ' + (x + bw) + ',' + (y + r) + 'V' + (f.y0 + f.h) + 'Z';
        el('path', { d: p, fill: s.color, class: 'mark' }, f.svg);
        const hit = el('rect', { x: x - 1, y: f.y0, width: bw + 2, height: f.h, fill: 'transparent' }, f.svg);
        hit.addEventListener('mousemove', function (ev) { showTip(ev, '<b>' + c + '</b><br><i class="sw" style="background:' + s.color + '"></i>' + s.name + ': <b>' + fmt(v) + (o.unit || '') + '</b>'); });
        if (o.labels && bw >= 18) text(f.svg, x + bw / 2, y - 5, fmt(v, 0), 'val', 'middle');
      });
    });
    legend(host, o.series);
  };

  // Çok serili çizgi grafik (crosshair + tooltip)
  AA.lineChart = function (host, o) {
    const W = o.width || 720, H = o.height || 300;
    const f = frame(host, W, H, { l: 64, r: 20, t: 16, b: 46 });
    let xs = []; o.series.forEach(function (s) { s.points.forEach(function (p) { xs.push(p[0]); }); });
    const xmin = o.xMin != null ? o.xMin : Math.min.apply(null, xs), xmax = o.xMax != null ? o.xMax : Math.max.apply(null, xs);
    let ys = []; o.series.forEach(function (s) { s.points.forEach(function (p) { if (p[1] != null) ys.push(p[1]); }); });
    const ymin = o.yMin != null ? o.yMin : Math.min(0, Math.min.apply(null, ys));
    const ymax = o.yMax != null ? o.yMax : niceMax(Math.max.apply(null, ys) * 1.05);
    yAxis(f, ymin, ymax, 4, o.unit, o.yLabel);
    const X = function (v) { return f.x0 + ((v - xmin) / (xmax - xmin || 1)) * f.w; };
    const Y = function (v) { return f.y0 + f.h - ((v - ymin) / (ymax - ymin || 1)) * f.h; };
    const nt = Math.min(8, xs.length);
    for (let i = 0; i <= nt; i++) {
      const v = xmin + ((xmax - xmin) * i) / nt;
      text(f.svg, X(v), f.y0 + f.h + 18, fmt(v, 0), 'ax', 'middle');
    }
    if (o.xLabel) text(f.svg, f.x0 + f.w / 2, H - 6, o.xLabel, 'axl', 'middle');
    o.series.forEach(function (s) {
      let d = '', pen = false;
      s.points.forEach(function (p) {
        if (p[1] == null) { pen = false; return; }
        d += (pen ? 'L' : 'M') + X(p[0]).toFixed(1) + ',' + Y(p[1]).toFixed(1); pen = true;
      });
      el('path', { d: d, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round', class: 'mark' }, f.svg);
      if (s.points.length <= 30) s.points.forEach(function (p) {
        if (p[1] != null) el('circle', { cx: X(p[0]), cy: Y(p[1]), r: 4, fill: s.color, stroke: '#fff', 'stroke-width': 2 }, f.svg);
      });
    });
    const cross = el('line', { y1: f.y0, y2: f.y0 + f.h, class: 'cross', style: 'display:none' }, f.svg);
    const hit = el('rect', { x: f.x0, y: f.y0, width: f.w, height: f.h, fill: 'transparent' }, f.svg);
    const allX = Array.from(new Set(xs)).sort(function (a, b) { return a - b; });
    hit.addEventListener('mousemove', function (ev) {
      const pt = f.svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
      const lp = pt.matrixTransform(f.svg.getScreenCTM().inverse());
      const xv = xmin + ((lp.x - f.x0) / f.w) * (xmax - xmin);
      let best = allX[0]; allX.forEach(function (x) { if (Math.abs(x - xv) < Math.abs(best - xv)) best = x; });
      cross.setAttribute('x1', X(best)); cross.setAttribute('x2', X(best)); cross.style.display = '';
      let h = '<b>' + (o.xName || '') + ' ' + fmt(best, 1) + (o.xUnit || '') + '</b>';
      o.series.forEach(function (s) {
        const p = s.points.find(function (q) { return q[0] === best; });
        if (p) h += '<br><i class="sw" style="background:' + s.color + '"></i>' + s.name + ': <b>' + (p[1] == null ? 'kayıp' : fmt(p[1]) + (o.unit || '')) + '</b>';
      });
      showTip(ev, h);
    });
    hit.addEventListener('mouseleave', function () { cross.style.display = 'none'; hideTip(); });
    legend(host, o.series);
  };

  // Paket zaman şeridi: her paket bir hücre
  AA.stripChart = function (host, packets, o) {
    o = o || {};
    const W = 720, cols = Math.min(50, packets.length), rows = Math.ceil(packets.length / cols);
    const cw = W / cols, ch = Math.min(22, cw), H = rows * (ch + 2) + 4;
    const f = frame(host, W, H, { l: 0, r: 0, t: 0, b: 0 });
    packets.forEach(function (p, i) {
      const c = i % cols, r = Math.floor(i / cols);
      const rc = el('rect', { x: c * cw + 1, y: r * (ch + 2) + 2, width: cw - 2, height: ch, rx: 3, fill: p.basarili ? AA.OK : AA.BAD, class: 'cell' }, f.svg);
      rc.addEventListener('mousemove', function (ev) {
        showTip(ev, '<b>Paket #' + p.no + '</b><br>' + (p.basarili ? '✔ Teslim edildi · ' + fmt(p.gecikme, 0) + ' ms · ' + p.atlama + ' atlama<br>RSSI ' + fmt(p.rssi) + ' dBm · SNR ' + fmt(p.snr) + ' dB' : '✖ Kayıp · ' + (p.kayipYeri || '')));
      });
    });
  };

  // Saçılım grafiği (ölçüm vs tahmin) + y=x referansı
  AA.scatterChart = function (host, pts, o) {
    const W = 720, H = 320;
    const f = frame(host, W, H, { l: 64, r: 20, t: 16, b: 46 });
    const max = o.max || 100;
    yAxis(f, 0, max, 5, o.unit, o.yLabel);
    const X = function (v) { return f.x0 + (v / max) * f.w; }, Y = function (v) { return f.y0 + f.h - (v / max) * f.h; };
    for (let i = 0; i <= 5; i++) text(f.svg, X((max * i) / 5), f.y0 + f.h + 18, fmt((max * i) / 5, 0) + (o.unit || ''), 'ax', 'middle');
    if (o.xLabel) text(f.svg, f.x0 + f.w / 2, H - 6, o.xLabel, 'axl', 'middle');
    el('line', { x1: X(0), y1: Y(0), x2: X(max), y2: Y(max), class: 'ref' }, f.svg);
    text(f.svg, X(max * 0.62) + 6, Y(max * 0.62) + 18, 'tam uyum çizgisi', 'ax', 'start');
    pts.forEach(function (p) {
      const c = el('circle', { cx: X(p.x), cy: Y(p.y), r: 6, fill: p.color || AA.SERIES[0], stroke: '#fff', 'stroke-width': 2, class: 'mark' }, f.svg);
      c.addEventListener('mousemove', function (ev) { showTip(ev, '<b>' + p.label + '</b><br>Ölçülen: ' + fmt(p.x) + (o.unit || '') + '<br>Tahmin: ' + fmt(p.y) + (o.unit || '')); });
    });
    if (o.series) legend(host, o.series);
  };
})();
