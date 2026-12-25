/* AfetAğı Lab — Radyo yayılım ve paket iletim modeli */
(function () {
  const AA = (window.AA = window.AA || {});

  AA.MATERIALS = {
    karton: { ad: 'Karton', db: 1.5, renk: '#c9a46e' },
    ahsap: { ad: 'Ahşap / Alçıpan', db: 4, renk: '#a8743f' },
    tugla: { ad: 'Tuğla', db: 9, renk: '#b4533c' },
    beton: { ad: 'Betonarme', db: 16, renk: '#6b7280' },
    doseme: { ad: 'Kat arası döşeme', db: 21, renk: '#3f4652' },
    metal: { ad: 'Metal / Çelik kapı', db: 26, renk: '#1f2733' }
  };
  AA.THICK = {
    ince: { ad: 'İnce', k: 0.6 },
    orta: { ad: 'Orta', k: 1 },
    kalin: { ad: 'Kalın', k: 1.6 }
  };
  // LoRa demodülasyon için gereken minimum SNR (dB)
  AA.SF_REQ = { 7: -7.5, 8: -10, 9: -12.5, 10: -15, 11: -17.5, 12: -20 };

  AA.defaultRadio = function () {
    return {
      txDbm: 0, sf: 7, bw: 125, payload: 20, cr: 1, gain: 2.0,
      freq: 868, n: 3.3, sigma: 4, nf: 6, girisim: 1.0,
      retries: 1, procMs: 12, backoffMs: 30,
      paket: 100, aralik: 8000, yonlendirme: 'otomatik', tohum: 42,
      algilama: 3
    };
  };

  // Tekrarlanabilir rastgele sayı üreteci
  AA.rng = function (seed) {
    let a = seed >>> 0 || 1;
    const r = function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.gauss = function () {
      let u = 0, v = 0;
      while (u === 0) u = r();
      while (v === 0) v = r();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
    };
    return r;
  };

  AA.normCdf = function (x) {
    const t = 1 / (1 + 0.2316419 * Math.abs(x));
    const d = 0.3989423 * Math.exp((-x * x) / 2);
    const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return x > 0 ? 1 - p : p;
  };

  // LoRa paket havada kalma süresi (ms) — Semtech formülü
  AA.airtime = function (sf, bw, payload, cr) {
    cr = cr || 1;
    const tSym = (Math.pow(2, sf) / (bw * 1000)) * 1000;
    const de = sf >= 11 && bw === 125 ? 1 : 0;
    const tPre = (8 + 4.25) * tSym;
    const nPay = 8 + Math.max(Math.ceil((8 * payload - 4 * sf + 28 + 16) / (4 * (sf - 2 * de))) * (cr + 4), 0);
    return tPre + nPay * tSym;
  };

  AA.noiseFloor = function (cfg) {
    return -174 + 10 * Math.log10(cfg.bw * 1000) + cfg.nf;
  };

  function segInter(p1, p2, p3, p4) {
    const d = (p2.x - p1.x) * (p4.y - p3.y) - (p2.y - p1.y) * (p4.x - p3.x);
    if (Math.abs(d) < 1e-9) return false;
    const ua = ((p4.x - p3.x) * (p1.y - p3.y) - (p4.y - p3.y) * (p1.x - p3.x)) / d;
    const ub = ((p2.x - p1.x) * (p1.y - p3.y) - (p2.y - p1.y) * (p1.x - p3.x)) / d;
    return ua > 0 && ua < 1 && ub >= 0 && ub <= 1;
  }

  // İki düğüm arasındaki bağlantı bütçesi
  AA.link = function (a, b, walls, cfg) {
    const d = Math.max(0.5, Math.hypot(a.x - b.x, a.y - b.y));
    const pl0 = 20 * Math.log10(cfg.freq) - 27.55; // 1 m serbest uzay kaybı
    const pl = pl0 + 10 * cfg.n * Math.log10(d);
    let wallLoss = 0; const crossed = [];
    (walls || []).forEach(function (w) {
      if (segInter(a, b, { x: w.x1, y: w.y1 }, { x: w.x2, y: w.y2 })) {
        const m = AA.MATERIALS[w.mat] || AA.MATERIALS.tugla;
        const k = (AA.THICK[w.kal] || AA.THICK.orta).k;
        wallLoss += m.db * k; crossed.push(w);
      }
    });
    const rssi = cfg.txDbm + 2 * cfg.gain - pl - wallLoss;
    const snr = rssi - AA.noiseFloor(cfg);
    const margin = snr - AA.SF_REQ[cfg.sf];
    const pOnce = AA.normCdf(margin / Math.max(cfg.sigma, 0.1)) * (1 - cfg.girisim / 100);
    const pHop = 1 - Math.pow(1 - pOnce, cfg.retries + 1);
    return { d: d, pl: pl, wallLoss: wallLoss, walls: crossed.length, rssi: rssi, snr: snr, margin: margin, pOnce: pOnce, pHop: pHop };
  };

  // En iyi yolu bul (Dijkstra, ağırlık: -ln(başarı) + atlama cezası)
  AA.bestPath = function (net, cfg, failed, srcId, dstId) {
    failed = failed || {};
    const nodes = net.nodes.filter(function (n) { return n.aktif !== false && !failed[n.id]; });
    const ids = nodes.map(function (n) { return n.id; });
    if (ids.indexOf(srcId) < 0 || ids.indexOf(dstId) < 0) return null;
    const byId = {}; nodes.forEach(function (n) { byId[n.id] = n; });
    const dist = {}, prev = {}, done = {};
    ids.forEach(function (i) { dist[i] = Infinity; });
    dist[srcId] = 0;
    while (true) {
      let u = null;
      ids.forEach(function (i) { if (!done[i] && (u === null || dist[i] < dist[u])) u = i; });
      if (u === null || dist[u] === Infinity) break;
      done[u] = true;
      if (u === dstId) break;
      ids.forEach(function (v) {
        if (done[v] || v === u) return;
        if (byId[v].rol === 'kaynak') return;
        const l = AA.link(byId[u], byId[v], net.walls, cfg);
        if (l.pHop < 0.03) return;
        const w = -Math.log(Math.max(l.pHop, 1e-6)) + 0.04 + (byId[v].yedek ? 0.15 : 0);
        if (dist[u] + w < dist[v]) { dist[v] = dist[u] + w; prev[v] = u; }
      });
    }
    if (dist[dstId] === Infinity) return null;
    const path = [dstId];
    while (path[0] !== srcId) path.unshift(prev[path[0]]);
    return path;
  };

  // Önceden belirlenmiş yol: kaynak → (yedek olmayan) röleler, kaynağa uzaklık sırasıyla → merkez
  AA.fixedPath = function (net) {
    const sd = srcDst(net);
    if (!sd.s || !sd.g) return null;
    const s = net.nodes.find(function (n) { return n.id === sd.s; });
    const rel = net.nodes.filter(function (n) { return n.rol === 'role' && !n.yedek && n.aktif !== false; })
      .sort(function (a, b) { return Math.hypot(a.x - s.x, a.y - s.y) - Math.hypot(b.x - s.x, b.y - s.y); });
    return [sd.s].concat(rel.map(function (n) { return n.id; })).concat([sd.g]);
  };

  AA.pathEstimate = function (net, cfg, path) {
    if (!path) return { p: 0, links: [] };
    const byId = {}; net.nodes.forEach(function (n) { byId[n.id] = n; });
    let p = 1; const links = [];
    for (let i = 0; i < path.length - 1; i++) {
      const l = AA.link(byId[path[i]], byId[path[i + 1]], net.walls, cfg);
      p *= l.pHop; links.push(l);
    }
    return { p: p, links: links };
  };

  function srcDst(net) {
    const s = net.nodes.find(function (n) { return n.rol === 'kaynak'; });
    const g = net.nodes.find(function (n) { return n.rol === 'merkez'; });
    return { s: s && s.id, g: g && g.id };
  }
  AA.srcDst = srcDst;

  // Paket paket simülasyon
  AA.simulate = function (net, cfg, scenario) {
    scenario = scenario || {};
    const rnd = AA.rng(cfg.tohum);
    const byId = {}; net.nodes.forEach(function (n) { byId[n.id] = n; });
    const sd = srcDst(net);
    const air = AA.airtime(cfg.sf, cfg.bw, cfg.payload, cfg.cr);
    const ackMs = AA.airtime(cfg.sf, cfg.bw, 4, cfg.cr);
    const events = [];
    const fails = (scenario.ariza || []).filter(function (f) { return f.dugum; });
    const mode = cfg.yonlendirme;
    const res = { packets: [], forward: {}, events: events, airtime: air };
    net.nodes.forEach(function (n) { if (n.rol === 'role') res.forward[n.id] = 0; });
    if (!sd.s || !sd.g) { res.hata = 'Ağda bir kaynak ve bir merkez düğüm olmalıdır.'; return finalize(res, cfg, fails); }

    function failedAt(i) {
      const f = {};
      fails.forEach(function (e) {
        if (i >= e.baslangic && (e.bitis == null || e.bitis === '' || i < e.bitis)) f[e.dugum] = true;
      });
      return f;
    }
    function planned(known) {
      if (mode === 'dogrudan') return [sd.s, sd.g];
      if (mode === 'sabit') return AA.fixedPath(net);
      return AA.bestPath(net, cfg, known, sd.s, sd.g) || null;
    }
    let route = planned({});
    events.push({ paket: 0, tip: 'bilgi', metin: route ? 'Başlangıç yolu: ' + route.map(nm).join(' → ') : 'Kullanılabilir yol bulunamadı' });
    let streak = 0; let known = {};
    function nm(id) { return (byId[id] && byId[id].ad) || id; }

    for (let i = 0; i < cfg.paket; i++) {
      const failed = failedAt(i);
      fails.forEach(function (e) {
        if (i === e.baslangic) events.push({ paket: i, tip: 'ariza', metin: nm(e.dugum) + ' devre dışı kaldı' });
        if (e.bitis != null && e.bitis !== '' && i === +e.bitis) events.push({ paket: i, tip: 'bilgi', metin: nm(e.dugum) + ' yeniden devrede' });
      });
      // Otomatik modda periyodik yol iyileştirme
      if (mode === 'otomatik' && i > 0 && i % 25 === 0) {
        Object.keys(known).forEach(function (k) { if (!failed[k]) delete known[k]; });
        const np = planned(known);
        if (np && route && np.join() !== route.join()) {
          route = np; events.push({ paket: i, tip: 'bilgi', metin: 'Yol güncellendi: ' + route.map(nm).join(' → ') });
        } else if (np && !route) route = np;
      }
      const pk = { no: i + 1, t: i * cfg.aralik, basarili: false, gecikme: null, yol: route ? route.slice() : [], atlama: 0, rssi: null, snr: null, kayipYeri: null, deneme: 0 };
      if (!route) { pk.kayipYeri = 'Yol yok'; res.packets.push(pk); continue; }
      let lat = 0; let ok = true;
      for (let h = 0; h < route.length - 1; h++) {
        const u = byId[route[h]], v = byId[route[h + 1]];
        if (failed[u.id] || failed[v.id]) { ok = false; pk.kayipAtlama = h; pk.kayipYeri = nm(failed[u.id] ? u.id : v.id) + ' (devre dışı)'; lat += air * (cfg.retries + 1); break; }
        const l = AA.link(u, v, net.walls, cfg);
        let hopOk = false;
        for (let a = 0; a <= cfg.retries; a++) {
          pk.deneme++;
          if (a > 0) lat += ackMs + cfg.backoffMs * (0.5 + rnd());
          lat += air + cfg.procMs * (0.6 + 0.8 * rnd());
          const snrS = l.snr + rnd.gauss() * cfg.sigma;
          const inter = rnd() < cfg.girisim / 100;
          if (snrS >= AA.SF_REQ[cfg.sf] && !inter) { hopOk = true; pk.rssi = l.rssi + (snrS - l.snr); pk.snr = snrS; break; }
        }
        if (!hopOk) { ok = false; pk.kayipAtlama = h; pk.kayipYeri = nm(u.id) + ' → ' + nm(v.id); break; }
        if (v.rol === 'role') res.forward[v.id] = (res.forward[v.id] || 0) + 1;
        pk.atlama++;
        if (h < route.length - 2) lat += cfg.backoffMs * rnd(); // aktarım bekleme
      }
      pk.basarili = ok; pk.gecikme = ok ? lat : null;
      res.packets.push(pk);
      if (ok) streak = 0; else streak++;
      if (mode === 'otomatik' && streak >= cfg.algilama) {
        Object.keys(failed).forEach(function (k) { known[k] = true; });
        const np = planned(known);
        if (np && np.join() !== route.join()) {
          route = np; streak = 0;
          events.push({ paket: i + 1, tip: 'yonlendirme', metin: 'Yeniden yönlendirme: ' + route.map(nm).join(' → ') });
        } else if (!np) {
          if (route) events.push({ paket: i + 1, tip: 'ariza', metin: 'Alternatif yol bulunamadı' });
          route = null; streak = 0;
          // Arıza bitince tekrar denenecek
          const nextRec = fails.filter(function (e) { return e.bitis != null && e.bitis !== '' && +e.bitis > i; }).map(function (e) { return +e.bitis; }).sort(function (a, b) { return a - b; })[0];
          if (nextRec != null) { known = {}; route = null; res._retryAt = nextRec; }
        } else streak = 0;
      }
      if (!route && res._retryAt != null && i + 1 >= res._retryAt) { known = {}; route = planned(failedAt(i + 1)); }
    }
    return finalize(res, cfg, fails);
  };

  function finalize(res, cfg, fails) {
    const ps = res.packets;
    const ok = ps.filter(function (p) { return p.basarili; });
    const lats = ok.map(function (p) { return p.gecikme; }).sort(function (a, b) { return a - b; });
    const avg = function (a) { return a.length ? a.reduce(function (s, x) { return s + x; }, 0) / a.length : null; };
    res.ozet = {
      gonderilen: ps.length, alinan: ok.length,
      pdr: ps.length ? (ok.length / ps.length) * 100 : 0,
      kayip: ps.length ? 100 - (ok.length / ps.length) * 100 : 0,
      ortGecikme: avg(lats), minGecikme: lats[0] || null, maxGecikme: lats[lats.length - 1] || null,
      p95Gecikme: lats.length ? lats[Math.min(lats.length - 1, Math.floor(lats.length * 0.95))] : null,
      ortRssi: avg(ok.map(function (p) { return p.rssi; })), ortSnr: avg(ok.map(function (p) { return p.snr; })),
      ortAtlama: avg(ok.map(function (p) { return p.atlama; })),
      gorevDongusu: (res.airtime * (1 + cfg.retries * 0.3)) / cfg.aralik * 100
    };
    // Toparlanma analizi
    res.toparlanma = fails.map(function (e) {
      const st = +e.baslangic;
      let firstFail = null, rec = null;
      for (let i = st; i < ps.length; i++) {
        if (!ps[i].basarili && firstFail === null) firstFail = i;
        if (firstFail !== null && ps[i].basarili) { rec = i; break; }
      }
      if (firstFail === null) return { dugum: e.dugum, durum: 'Kesinti etkilemedi', paket: 0, sure: 0 };
      if (rec === null) return { dugum: e.dugum, durum: 'Toparlanamadı', paket: ps.length - firstFail, sure: null };
      return { dugum: e.dugum, durum: 'Toparlandı', paket: rec - firstFail, sure: (rec - firstFail) * cfg.aralik };
    });
    return res;
  }

  // Koridor modeli: senaryo matrisi ve mesafe taraması için soyut yerleşim
  AA.TOPOLOGIES = {
    dogrudan: 'Doğrudan bağlantı',
    role1: 'Bir aktarım düğümü',
    role2: 'İki aktarım düğümü (seri)',
    paralel: 'Paralel iki aktarım düğümü'
  };
  AA.corridor = function (opt) {
    const D = opt.mesafe, w = opt.duvar;
    const nodes = [{ id: 'S', ad: 'Kaynak', rol: 'kaynak', x: 0, y: 10 }, { id: 'G', ad: 'Merkez', rol: 'merkez', x: D, y: 10 }];
    if (opt.topo === 'role1') nodes.push({ id: 'R1', ad: 'Röle 1', rol: 'role', x: D / 2 + 0.01, y: 10 });
    if (opt.topo === 'role2') { nodes.push({ id: 'R1', ad: 'Röle 1', rol: 'role', x: D / 3 + 0.01, y: 10 }); nodes.push({ id: 'R2', ad: 'Röle 2', rol: 'role', x: (2 * D) / 3 + 0.01, y: 10 }); }
    if (opt.topo === 'paralel') { nodes.push({ id: 'R1', ad: 'Röle 1', rol: 'role', x: D / 2 + 0.01, y: 8 }); nodes.push({ id: 'R2', ad: 'Röle 2', rol: 'role', x: D / 2 + 0.01, y: 12, yedek: true }); }
    const walls = [];
    for (let k = 1; k <= w; k++) {
      const x = (D * k) / (w + 1);
      walls.push({ x1: x, y1: 0, x2: x, y2: 20, mat: opt.malzeme, kal: opt.kalinlik || 'orta' });
    }
    return { nodes: nodes, walls: walls };
  };
})();
