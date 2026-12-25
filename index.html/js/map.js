/* AfetAğı Lab — Etkileşimli ağ haritası */
(function () {
  const AA = (window.AA = window.AA || {});
  const NS = 'http://www.w3.org/2000/svg';
  AA.MAP_W = 60; AA.MAP_H = 34;
  AA.ROLE = {
    kaynak: { ad: 'Kaynak düğüm', renk: '#257de0', kisa: 'K' },
    role: { ad: 'Aktarım (röle) düğümü', renk: '#00a383', kisa: 'R' },
    merkez: { ad: 'Merkez düğüm', renk: '#6a4ce2', kisa: 'M' }
  };

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  AA.PRESETS = {
    dogrudan: { ad: 'Doğrudan bağlantı', aciklama: 'Kaynak ile merkez arasında aracı düğüm olmadan tek bağlantı.' },
    role1: { ad: 'Tek aktarım düğümü', aciklama: 'Kalın betonarme perdenin önüne yerleştirilmiş bir röle.' },
    role2: { ad: 'İki aktarım düğümü', aciklama: 'Seri bağlı iki röle ile çok atlamalı iletim.' },
    paralel: { ad: 'Paralel yedekli ağ', aciklama: 'İki paralel röle; biri arızalanırsa diğeri devreye girer.' },
    bos: { ad: 'Boş kat planı', aciklama: 'Kendi yerleşiminizi sıfırdan çizin.' }
  };
  AA.preset = function (key) {
    const walls = [
      { id: 'w1', x1: 18, y1: 2, x2: 18, y2: 32, mat: 'tugla', kal: 'orta' },
      { id: 'w2', x1: 30, y1: 2, x2: 30, y2: 32, mat: 'beton', kal: 'kalin' },
      { id: 'w3', x1: 42, y1: 2, x2: 42, y2: 32, mat: 'tugla', kal: 'orta' },
      { id: 'w4', x1: 2, y1: 24, x2: 18, y2: 24, mat: 'ahsap', kal: 'orta' },
      { id: 'w5', x1: 42, y1: 10, x2: 58, y2: 10, mat: 'ahsap', kal: 'ince' }
    ];
    const S = { id: 'K1', ad: 'Kaynak', rol: 'kaynak', x: 7, y: 15, aktif: true };
    const G = { id: 'M1', ad: 'Merkez', rol: 'merkez', x: 53, y: 19, aktif: true };
    let nodes = [S, G];
    if (key === 'role1') nodes.push({ id: 'R1', ad: 'Röle 1', rol: 'role', x: 26, y: 16, aktif: true });
    if (key === 'role2') { nodes.push({ id: 'R1', ad: 'Röle 1', rol: 'role', x: 24, y: 16, aktif: true }); nodes.push({ id: 'R2', ad: 'Röle 2', rol: 'role', x: 36, y: 17, aktif: true }); }
    if (key === 'paralel') { nodes.push({ id: 'R1', ad: 'Röle 1', rol: 'role', x: 26, y: 9, aktif: true }); nodes.push({ id: 'R2', ad: 'Röle 2', rol: 'role', x: 26, y: 25, aktif: true, yedek: true }); }
    if (key === 'bos') return { nodes: [S, G], walls: [], plan: 'bos' };
    return { nodes: nodes, walls: walls, plan: key };
  };

  // Haritayı çiz. opt: {editable, route, failed, links, onChange, onSelect, selected, tool, wallMat, wallKal}
  AA.drawMap = function (host, net, cfg, opt) {
    opt = opt || {};
    host.innerHTML = '';
    const svg = el('svg', { viewBox: '-0.5 -0.5 ' + (AA.MAP_W + 1) + ' ' + (AA.MAP_H + 1), class: 'netmap' + (opt.editable ? ' editable tool-' + (opt.tool || 'sec') : '') }, host);
    // Izgara
    const g0 = el('g', { class: 'gridg' }, svg);
    el('rect', { x: 0, y: 0, width: AA.MAP_W, height: AA.MAP_H, class: 'floor', rx: 0.6 }, g0);
    for (let x = 0; x <= AA.MAP_W; x += 2) el('line', { x1: x, y1: 0, x2: x, y2: AA.MAP_H, class: x % 10 === 0 ? 'g10' : 'g2' }, g0);
    for (let y = 0; y <= AA.MAP_H; y += 2) el('line', { x1: 0, y1: y, x2: AA.MAP_W, y2: y, class: y % 10 === 0 ? 'g10' : 'g2' }, g0);
    // Ölçek çubuğu
    const sc = el('g', { class: 'scale' }, svg);
    el('line', { x1: 1, y1: AA.MAP_H - 1, x2: 11, y2: AA.MAP_H - 1 }, sc);
    el('line', { x1: 1, y1: AA.MAP_H - 1.4, x2: 1, y2: AA.MAP_H - 0.6 }, sc);
    el('line', { x1: 11, y1: AA.MAP_H - 1.4, x2: 11, y2: AA.MAP_H - 0.6 }, sc);
    const st = el('text', { x: 6, y: AA.MAP_H - 1.6, 'text-anchor': 'middle' }, sc); st.textContent = '10 m';

    const byId = {}; net.nodes.forEach(function (n) { byId[n.id] = n; });
    const failed = opt.failed || {};

    // Duvarlar
    const gw = el('g', {}, svg);
    net.walls.forEach(function (w) {
      const m = AA.MATERIALS[w.mat] || AA.MATERIALS.tugla;
      const sw = { ince: 0.3, orta: 0.5, kalin: 0.8 }[w.kal] || 0.5;
      const ln = el('line', { x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2, stroke: m.renk, 'stroke-width': sw, 'stroke-linecap': 'round', class: 'wall' + (opt.selected === w.id ? ' sel' : '') }, gw);
      ln.dataset.id = w.id;
      const hit = el('line', { x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2, stroke: 'transparent', 'stroke-width': 1.4, class: 'wallhit' }, gw);
      hit.dataset.id = w.id; hit.dataset.kind = 'wall';
      hit.addEventListener('mousemove', function (ev) {
        if (opt.dragging) return;
        AA.showTip(ev, '<b>' + m.ad + '</b> · ' + AA.THICK[w.kal].ad + '<br>Zayıflatma ≈ ' + AA.fmt(m.db * AA.THICK[w.kal].k) + ' dB<br>Uzunluk ' + AA.fmt(Math.hypot(w.x2 - w.x1, w.y2 - w.y1)) + ' m');
      });
      hit.addEventListener('mouseleave', AA.hideTip);
    });

    // Bağlantılar
    const gl = el('g', {}, svg);
    if (opt.links) {
      const act = net.nodes.filter(function (n) { return n.aktif !== false && !failed[n.id]; });
      for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) {
        const l = AA.link(act[i], act[j], net.walls, cfg);
        if (l.pHop < 0.2) continue;
        const c = l.pHop > 0.9 ? '#1a9b4b' : l.pHop > 0.6 ? '#e0a100' : '#d93b3b';
        const ln = el('line', { x1: act[i].x, y1: act[i].y, x2: act[j].x, y2: act[j].y, stroke: c, class: 'link' }, gl);
        const a = act[i], b = act[j];
        const hit = el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, stroke: 'transparent', 'stroke-width': 0.9 }, gl);
        hit.addEventListener('mousemove', function (ev) {
          AA.showTip(ev, '<b>' + a.ad + ' ↔ ' + b.ad + '</b><br>Mesafe ' + AA.fmt(l.d) + ' m · ' + l.walls + ' engel (' + AA.fmt(l.wallLoss) + ' dB)<br>RSSI ' + AA.fmt(l.rssi) + ' dBm · SNR ' + AA.fmt(l.snr) + ' dB<br>Tahmini bağlantı başarısı: <b>%' + AA.fmt(l.pHop * 100, 0) + '</b>');
        });
        hit.addEventListener('mouseleave', AA.hideTip);
        void ln;
      }
    }
    if (opt.route && opt.route.length > 1) {
      for (let i = 0; i < opt.route.length - 1; i++) {
        const a = byId[opt.route[i]], b = byId[opt.route[i + 1]];
        if (!a || !b) continue;
        el('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'route' }, gl);
      }
    }
    // Paket katmanı
    el('g', { class: 'pkt-layer' }, svg);

    // Düğümler
    const gn = el('g', {}, svg);
    net.nodes.forEach(function (n) {
      const r = AA.ROLE[n.rol] || AA.ROLE.role;
      const off = n.aktif === false || failed[n.id];
      const g = el('g', { class: 'node' + (opt.selected === n.id ? ' sel' : '') + (off ? ' off' : ''), transform: 'translate(' + n.x + ' ' + n.y + ')' }, gn);
      g.dataset.id = n.id; g.dataset.kind = 'node';
      el('circle', { r: 2.1, class: 'halo', fill: r.renk }, g);
      el('circle', { r: 1.15, fill: off ? '#9aa3ae' : r.renk, stroke: '#fff', 'stroke-width': 0.25 }, g);
      const t = el('text', { y: 0.45, 'text-anchor': 'middle', class: 'nk' }, g); t.textContent = r.kisa;
      const lb = el('text', { y: 2.7, 'text-anchor': 'middle', class: 'nl' }, g); lb.textContent = n.ad + (n.yedek ? ' (yedek)' : '');
      if (off) { el('path', { d: 'M-1.6,-1.6L1.6,1.6M1.6,-1.6L-1.6,1.6', class: 'xmark' }, g); }
      g.addEventListener('mousemove', function (ev) {
        if (opt.dragging) return;
        AA.showTip(ev, '<b>' + n.ad + '</b><br>' + r.ad + '<br>Konum: ' + AA.fmt(n.x) + ' m, ' + AA.fmt(n.y) + ' m' + (off ? '<br><span style="color:#d93b3b">Devre dışı</span>' : ''));
      });
      g.addEventListener('mouseleave', AA.hideTip);
    });

    if (opt.editable) bindEditor(svg, net, opt);
    return svg;
  };

  function svgPoint(svg, ev) {
    const pt = svg.createSVGPoint(); pt.x = ev.clientX; pt.y = ev.clientY;
    const p = pt.matrixTransform(svg.getScreenCTM().inverse());
    return { x: Math.max(0.5, Math.min(AA.MAP_W - 0.5, p.x)), y: Math.max(0.5, Math.min(AA.MAP_H - 0.5, p.y)) };
  }
  function snap(v, s) { return Math.round(v / s) * s; }

  function bindEditor(svg, net, opt) {
    let drag = null, draw = null, preview = null;
    svg.addEventListener('pointerdown', function (ev) {
      const p = svgPoint(svg, ev);
      const target = ev.target.closest('[data-kind]');
      const tool = opt.tool || 'sec';
      if (tool === 'sil' && target) {
        const id = target.dataset.id;
        if (target.dataset.kind === 'node') {
          const n = net.nodes.find(function (x) { return x.id === id; });
          if (n && n.rol !== 'role' && net.nodes.filter(function (x) { return x.rol === n.rol; }).length <= 1) { opt.onToast && opt.onToast('Ağda en az bir ' + (n.rol === 'kaynak' ? 'kaynak' : 'merkez') + ' düğüm kalmalıdır.'); return; }
          net.nodes = net.nodes.filter(function (x) { return x.id !== id; });
        } else net.walls = net.walls.filter(function (x) { return x.id !== id; });
        opt.onChange && opt.onChange(null); return;
      }
      if (tool === 'dugum') {
        let k = 1; while (net.nodes.some(function (n) { return n.id === 'R' + k; })) k++;
        const n = { id: 'R' + k, ad: 'Röle ' + k, rol: 'role', x: snap(p.x, 0.5), y: snap(p.y, 0.5), aktif: true };
        net.nodes.push(n); opt.onChange && opt.onChange(n.id); return;
      }
      if (tool === 'duvar') {
        draw = { x1: snap(p.x, 1), y1: snap(p.y, 1) };
        preview = el('line', { x1: draw.x1, y1: draw.y1, x2: draw.x1, y2: draw.y1, class: 'wallprev', stroke: AA.MATERIALS[opt.wallMat || 'tugla'].renk }, svg);
        svg.setPointerCapture(ev.pointerId); return;
      }
      if (target) {
        const id = target.dataset.id;
        opt.onSelect && opt.onSelect(id);
        if (target.dataset.kind === 'node') {
          const n = net.nodes.find(function (x) { return x.id === id; });
          drag = { n: n, g: target, moved: false };
          opt.dragging = true; AA.hideTip();
          svg.setPointerCapture(ev.pointerId);
        }
      } else opt.onSelect && opt.onSelect(null);
    });
    svg.addEventListener('pointermove', function (ev) {
      if (drag) {
        const p = svgPoint(svg, ev);
        drag.n.x = snap(p.x, 0.5); drag.n.y = snap(p.y, 0.5); drag.moved = true;
        drag.g.setAttribute('transform', 'translate(' + drag.n.x + ' ' + drag.n.y + ')');
        opt.onMove && opt.onMove(drag.n);
      } else if (draw && preview) {
        const p = svgPoint(svg, ev);
        let x2 = snap(p.x, 1), y2 = snap(p.y, 1);
        if (!ev.shiftKey) { if (Math.abs(x2 - draw.x1) > Math.abs(y2 - draw.y1)) y2 = draw.y1; else x2 = draw.x1; }
        draw.x2 = x2; draw.y2 = y2;
        preview.setAttribute('x2', x2); preview.setAttribute('y2', y2);
      }
    });
    svg.addEventListener('pointerup', function () {
      if (drag) { const moved = drag.moved, id = drag.n.id; drag = null; opt.dragging = false; if (moved) opt.onChange && opt.onChange(id); }
      if (draw) {
        if (draw.x2 != null && Math.hypot(draw.x2 - draw.x1, draw.y2 - draw.y1) >= 1) {
          let k = 1; while (net.walls.some(function (w) { return w.id === 'w' + k; })) k++;
          const w = { id: 'w' + k, x1: draw.x1, y1: draw.y1, x2: draw.x2, y2: draw.y2, mat: opt.wallMat || 'tugla', kal: opt.wallKal || 'orta' };
          net.walls.push(w); draw = null; opt.onChange && opt.onChange(w.id); return;
        }
        draw = null; if (preview) preview.remove();
      }
    });
  }

  // Animasyonlu paket noktası
  AA.animatePacket = function (svg, net, path, upTo, ok, ms, done) {
    const layer = svg.querySelector('.pkt-layer');
    const byId = {}; net.nodes.forEach(function (n) { byId[n.id] = n; });
    const dot = el('circle', { r: 0.7, class: 'pkt' }, layer);
    const pts = path.slice(0, upTo + 2).map(function (id) { return byId[id]; }).filter(Boolean);
    if (pts.length < 2) { dot.remove(); done && done(); return; }
    const segs = pts.length - 1, start = performance.now();
    function step(now) {
      let t = Math.max(0, (now - start) / (ms * segs));
      if (t >= 1) t = 1;
      let pos = t * segs, i = Math.max(0, Math.min(segs - 1, Math.floor(pos))), f = pos - i;
      // Kayıp paket son atlamanın yarısında kaybolur
      if (!ok && i === segs - 1) f = Math.min(f, 0.55);
      const a = pts[i], b = pts[i + 1];
      dot.setAttribute('cx', a.x + (b.x - a.x) * f); dot.setAttribute('cy', a.y + (b.y - a.y) * f);
      if (t < 1) requestAnimationFrame(step);
      else {
        dot.setAttribute('class', 'pkt ' + (ok ? 'ok' : 'bad'));
        setTimeout(function () { dot.remove(); }, ok ? 250 : 500);
        done && done();
      }
    }
    requestAnimationFrame(step);
  };
})();
