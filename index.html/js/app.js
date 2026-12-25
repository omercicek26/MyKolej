/* AfetAğı Lab — uygulama arayüzü */
(function () {
  const AA = window.AA;
  const $ = function (s, r) { return (r || document).querySelector(s); };
  const $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  const fmt = AA.fmt;
  const KEY = 'afetagi-lab-v1';

  const VIEWS = {
    panel: ['Genel Bakış', 'Düşük güçlü haberleşme ağlarını tasarlayın, simüle edin ve ölçümlerle karşılaştırın.'],
    harita: ['Ağ Tasarımı', 'Kat planını çizin, düğümleri yerleştirin ve bağlantı kalitesini anlık görün.'],
    simulasyon: ['Simülasyon', 'Test paketlerini gönderin, iletimi harita üzerinde canlı izleyin.'],
    analiz: ['Paket Analizi', 'Teslim oranı, kayıp, gecikme ve bağlantı sürekliliği ayrıntıları.'],
    karsilastirma: ['Senaryo Karşılaştırma', 'Topoloji, engel malzemesi ve mesafenin etkisini yan yana görün.'],
    olcum: ['Ölçüm Kayıtları', 'Fiziksel düzenekten alınan ölçümleri içe aktarın veya elle girin.'],
    dogrulama: ['Ölçüm ↔ Simülasyon', 'Saha ölçümlerini teorik tahminlerle karşılaştırın.'],
    kayitlar: ['Kayıtlar & Dışa Aktarım', 'Sonuçları CSV veya Excel olarak indirin, projenizi kaydedin.'],
    yardim: ['Kullanım Kılavuzu', 'Ekranlar, dosya biçimi ve hesaplama modeli.']
  };

  // ---------- Durum ----------
  let S;
  function fresh() {
    return { net: AA.preset('role1'), preset: 'role1', cfg: AA.defaultRadio(), senaryo: { ariza: [] }, runs: [], last: null, olcumler: [], matris: null };
  }
  function load() {
    try { const j = JSON.parse(localStorage.getItem(KEY)); if (j && j.net) { S = Object.assign(fresh(), j); S.cfg = Object.assign(AA.defaultRadio(), j.cfg); return; } } catch (e) { /* yoksay */ }
    S = fresh();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { toast('Tarayıcı depolama alanı dolu; proje dosyası olarak kaydedin.'); }
  }
  function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('show'); }, 2600); }
  AA.toast = toast;

  // ---------- Gezinme ----------
  let current = 'panel';
  function go(v) {
    if (!VIEWS[v]) v = 'panel';
    current = v;
    $$('#nav a').forEach(function (a) { a.classList.toggle('active', a.dataset.view === v); });
    $$('.view').forEach(function (s) { s.classList.toggle('active', s.id === 'v-' + v); });
    $('#vtitle').textContent = VIEWS[v][0]; $('#vsub').textContent = VIEWS[v][1];
    $('.side').classList.remove('open');
    if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
    render(v);
    window.scrollTo(0, 0);
  }
  function render(v) {
    ({ panel: renderPanel, harita: renderHarita, simulasyon: renderSim, analiz: renderAnaliz, karsilastirma: renderKars, olcum: renderOlcum, dogrulama: renderDog, kayitlar: renderKayit, yardim: renderYardim })[v]();
    chip();
  }
  function chip() {
    const p = AA.PRESETS[S.preset];
    $('#scnChip').textContent = (p ? p.ad : 'Özel yerleşim') + ' · ' + S.net.nodes.length + ' düğüm · ' + S.net.walls.length + ' engel';
  }

  // ---------- Yardımcılar ----------
  function nodeName(id) { const n = S.net.nodes.find(function (x) { return x.id === id; }); return n ? n.ad : id; }
  function kpi(label, val, sub, cls) { return '<div class="kpi ' + (cls || '') + '"><span>' + label + '</span><b>' + val + '</b>' + (sub ? '<small>' + sub + '</small>' : '') + '</div>'; }
  function table(cols, rows) {
    let h = '<table><thead><tr>' + cols.map(function (c) { return '<th class="' + (c.num ? 'num' : '') + '">' + c.t + '</th>'; }).join('') + '</tr></thead><tbody>';
    rows.forEach(function (r) { h += '<tr>' + cols.map(function (c, i) { return '<td class="' + (c.num ? 'num' : '') + '">' + (r[i] == null ? '—' : r[i]) + '</td>'; }).join('') + '</tr>'; });
    return h + '</tbody></table>';
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function stamp() { const d = new Date(); return d.toLocaleDateString('tr-TR') + ' ' + d.toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }); }
  function pdrPill(p) { return '<span class="pill ' + (p >= 90 ? 'ok' : p >= 60 ? 'warn' : 'bad') + '">%' + fmt(p) + '</span>'; }

  // ---------- Dışa aktarım ----------
  function download(name, content, mime) {
    const blob = new Blob([content], { type: mime });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function toCsv(head, rows) {
    const cell = function (v) {
      if (v == null) return '';
      if (typeof v === 'number') return String(Math.round(v * 1000) / 1000).replace('.', ',');
      const s = String(v); return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    };
    return '\ufeff' + [head].concat(rows).map(function (r) { return r.map(cell).join(';'); }).join('\r\n');
  }
  function toXls(sheet, head, rows) {
    const x = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    const row = function (r, bold) {
      return '<Row>' + r.map(function (v) {
        if (typeof v === 'number' && isFinite(v)) return '<Cell><Data ss:Type="Number">' + (Math.round(v * 1000) / 1000) + '</Data></Cell>';
        return '<Cell' + (bold ? ' ss:StyleID="h"' : '') + '><Data ss:Type="String">' + x(v == null ? '' : v) + '</Data></Cell>';
      }).join('') + '</Row>';
    };
    return '<?xml version="1.0" encoding="UTF-8"?>\n<?mso-application progid="Excel.Sheet"?>\n<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Styles><Style ss:ID="h"><Font ss:Bold="1"/><Interior ss:Color="#E6F3EF" ss:Pattern="Solid"/></Style></Styles><Worksheet ss:Name="' + x(sheet) + '"><Table>' + row(head, true) + rows.map(function (r) { return row(r); }).join('') + '</Table></Worksheet></Workbook>';
  }
  function exportData(kind, format) {
    const d = dataset(kind);
    if (!d) { toast('Dışa aktarılacak veri yok.'); return; }
    if (format === 'xls') download(d.file + '.xls', toXls(d.sheet, d.head, d.rows), 'application/vnd.ms-excel');
    else download(d.file + '.csv', toCsv(d.head, d.rows), 'text/csv;charset=utf-8');
    toast(d.rows.length + ' satır indirildi.');
  }
  function dataset(kind) {
    if (kind === 'paket') {
      if (!S.last) return null;
      return { file: 'paket_kayitlari', sheet: 'Paketler', head: ['paket_no', 'zaman_ms', 'durum', 'gecikme_ms', 'atlama', 'yol', 'rssi_dbm', 'snr_db', 'deneme', 'kayip_yeri'],
        rows: S.last.packets.map(function (p) { return [p.no, p.t, p.basarili ? 'teslim' : 'kayip', p.gecikme, p.atlama, p.yol.map(nodeName).join(' > '), p.basarili ? p.rssi : null, p.basarili ? p.snr : null, p.deneme, p.kayipYeri || '']; }) };
    }
    if (kind === 'ozet') {
      const runs = S.runs.length ? S.runs : (S.last ? [S.last] : []);
      if (!runs.length) return null;
      return { file: 'calistirma_ozetleri', sheet: 'Özetler', head: ['ad', 'tarih', 'yerlesim', 'yonlendirme', 'tx_dbm', 'sf', 'gonderilen', 'alinan', 'teslim_orani_yuzde', 'kayip_yuzde', 'ort_gecikme_ms', 'p95_gecikme_ms', 'ort_rssi_dbm', 'ort_snr_db', 'kesinti_toparlanma'],
        rows: runs.map(function (r) { const o = r.ozet; return [r.ad, r.tarih, r.yerlesim, r.cfg.yonlendirme, r.cfg.txDbm, r.cfg.sf, o.gonderilen, o.alinan, o.pdr, o.kayip, o.ortGecikme, o.p95Gecikme, o.ortRssi, o.ortSnr, (r.toparlanma || []).map(function (t) { return nodeName(t.dugum) + ': ' + t.durum + (t.sure != null ? ' (' + t.sure + ' ms)' : ''); }).join(' | ')]; }) };
    }
    if (kind === 'matris') {
      if (!S.matris) return null;
      return { file: 'senaryo_matrisi', sheet: 'Matris', head: ['topoloji', 'malzeme', 'mesafe_m', 'engel_sayisi', 'kalinlik', 'gonderilen', 'alinan', 'teslim_orani_yuzde', 'kayip_yuzde', 'ort_gecikme_ms', 'ort_rssi_dbm'],
        rows: S.matris.rows.map(function (r) { return [AA.TOPOLOGIES[r.topo], AA.MATERIALS[r.mat].ad, r.mesafe, r.duvar, AA.THICK[r.kal].ad, r.o.gonderilen, r.o.alinan, r.o.pdr, r.o.kayip, r.o.ortGecikme, r.o.ortRssi]; }) };
    }
    if (kind === 'olcum') {
      if (!S.olcumler.length) return null;
      return { file: 'olcum_kayitlari', sheet: 'Ölçümler', head: ['deney', 'topoloji', 'malzeme', 'engel_sayisi', 'mesafe_m', 'gonderilen', 'alinan', 'ort_gecikme_ms', 'ort_rssi_dbm', 'ort_snr_db'],
        rows: S.olcumler.map(function (m) { return [m.ad, m.topo, m.mat, m.duvar, m.mesafe, m.gon, m.al, m.gec, m.rssi, m.snr]; }) };
    }
    if (kind === 'dogrulama') {
      const c = compare(); if (!c.length) return null;
      return { file: 'olcum_tahmin_karsilastirma', sheet: 'Karşılaştırma', head: ['deney', 'topoloji', 'malzeme', 'mesafe_m', 'olculen_teslim_yuzde', 'tahmin_teslim_yuzde', 'fark_yuzde_puan', 'olculen_gecikme_ms', 'tahmin_gecikme_ms', 'olculen_rssi_dbm', 'tahmin_rssi_dbm'],
        rows: c.map(function (r) { return [r.m.ad, AA.TOPOLOGIES[r.m.topo] || r.m.topo, (AA.MATERIALS[r.m.mat] || {}).ad || r.m.mat, r.m.mesafe, r.mp, r.sp, r.sp - r.mp, r.m.gec, r.s.ortGecikme, r.m.rssi, r.s.ortRssi]; }) };
    }
  }

  // ---------- GENEL BAKIŞ ----------
  function renderPanel() {
    const route = S.net && AA.simulate ? planRoute() : null;
    AA.drawMap($('#heroMap'), S.net, S.cfg, { route: route, links: false });
    const r = S.last;
    if (r) {
      const o = r.ozet;
      $('#panelKpis').innerHTML = kpi('Paket teslim oranı', '%' + fmt(o.pdr), o.alinan + ' / ' + o.gonderilen + ' paket', o.pdr >= 90 ? 'ok' : o.pdr < 60 ? 'bad' : '') +
        kpi('Paket kaybı', '%' + fmt(o.kayip), (o.gonderilen - o.alinan) + ' paket', o.kayip > 10 ? 'bad' : '') +
        kpi('Ortalama gecikme', fmt(o.ortGecikme, 0) + ' ms', 'P95: ' + fmt(o.p95Gecikme, 0) + ' ms') +
        kpi('Ortalama RSSI', fmt(o.ortRssi) + ' dBm', 'SNR ' + fmt(o.ortSnr) + ' dB') +
        kpi('Ortalama atlama', fmt(o.ortAtlama), 'düğüm arası geçiş');
      $('#panelRunName').textContent = r.ad;
      AA.stripChart($('#panelStrip'), r.packets);
    } else {
      $('#panelKpis').innerHTML = kpi('Paket teslim oranı', '—', 'henüz çalıştırma yok') + kpi('Paket kaybı', '—') + kpi('Ortalama gecikme', '—') + kpi('Ortalama RSSI', '—') + kpi('Düğüm sayısı', S.net.nodes.length);
      $('#panelStrip').innerHTML = '<div class="empty">Simülasyon çalıştırıldığında paket teslim durumu burada görünür.</div>';
      $('#panelRunName').textContent = '';
    }
    runList($('#panelRuns'), 5);
  }
  function runList(host, limit) {
    const runs = S.runs.slice().reverse().slice(0, limit || 100);
    if (!runs.length) { host.innerHTML = '<div class="empty">Kayıtlı çalıştırma yok.</div>'; return; }
    host.innerHTML = runs.map(function (r) {
      return '<div class="runitem"><div class="t"><b>' + esc(r.ad) + '</b><span>' + r.tarih + ' · ' + esc(r.yerlesim) + ' · ' + r.ozet.gonderilen + ' paket · ' + fmt(r.ozet.ortGecikme, 0) + ' ms</span></div>' + pdrPill(r.ozet.pdr) +
        (limit > 10 ? ' <button class="btn sm" data-open="' + r.id + '">Aç</button> <button class="icon-btn" data-del="' + r.id + '" title="Sil">✕</button>' : '') + '</div>';
    }).join('');
    $$('[data-open]', host).forEach(function (b) { b.onclick = function () { const r = S.runs.find(function (x) { return x.id === b.dataset.open; }); if (r) { S.last = r; save(); go('analiz'); } }; });
    $$('[data-del]', host).forEach(function (b) { b.onclick = function () { S.runs = S.runs.filter(function (x) { return x.id !== b.dataset.del; }); save(); renderKayit(); }; });
  }
  function planRoute() {
    const sd = AA.srcDst(S.net);
    if (S.cfg.yonlendirme === 'dogrudan') return [sd.s, sd.g];
    if (S.cfg.yonlendirme === 'sabit') return AA.fixedPath(S.net);
    return AA.bestPath(S.net, S.cfg, {}, sd.s, sd.g);
  }

  // ---------- AĞ TASARIMI ----------
  let tool = 'sec', selected = null;
  function renderHarita() {
    const route = $('#showRoute').checked ? planRoute() : null;
    AA.drawMap($('#editMap'), S.net, S.cfg, {
      editable: true, tool: tool, selected: selected, links: $('#showLinks').checked, route: route,
      wallMat: $('#wallMat').value, wallKal: $('#wallKal').value,
      onSelect: function (id) { selected = id; renderProps(); highlight(); },
      onChange: function (id) { selected = id; S.preset = 'ozel'; save(); renderHarita(); },
      onMove: function () { renderProps(); },
      onToast: toast
    });
    renderProps(); renderLinks(); chip();
  }
  function highlight() {
    $$('#editMap .node, #editMap .wall').forEach(function (e) { e.classList.toggle('sel', e.dataset.id === selected); });
  }
  function renderProps() {
    const c = $('#propCard');
    const n = S.net.nodes.find(function (x) { return x.id === selected; });
    const w = S.net.walls.find(function (x) { return x.id === selected; });
    if (n) {
      c.innerHTML = '<div class="card-h"><h3>Düğüm özellikleri</h3></div><div class="prop">' +
        '<label>Ad<input id="p-ad" value="' + esc(n.ad) + '"></label>' +
        '<label>Görev<select id="p-rol"><option value="kaynak">Kaynak düğüm</option><option value="role">Aktarım (röle) düğümü</option><option value="merkez">Merkez düğüm</option></select></label>' +
        '<div class="rowc"><label class="tog"><input type="checkbox" id="p-aktif"' + (n.aktif !== false ? ' checked' : '') + '> Devrede</label>' +
        (n.rol === 'role' ? '<label class="tog"><input type="checkbox" id="p-yedek"' + (n.yedek ? ' checked' : '') + '> Yedek düğüm</label>' : '') + '</div>' +
        '<div class="meta">Konum: <b>' + fmt(n.x) + ' m, ' + fmt(n.y) + ' m</b><br>Kimlik: ' + n.id + '</div></div>';
      $('#p-rol').value = n.rol;
      $('#p-ad').oninput = function () { n.ad = this.value; save(); renderLinks(); const lb = $('#editMap .node[data-id="' + n.id + '"] .nl'); if (lb) lb.textContent = n.ad; };
      $('#p-rol').onchange = function () {
        if (this.value !== 'role') S.net.nodes.forEach(function (x) { if (x !== n && x.rol === this.value) x.rol = 'role'; }, this);
        n.rol = this.value; S.preset = 'ozel'; save(); renderHarita();
      };
      $('#p-aktif').onchange = function () { n.aktif = this.checked; save(); renderHarita(); };
      if ($('#p-yedek')) $('#p-yedek').onchange = function () { n.yedek = this.checked; save(); renderHarita(); };
    } else if (w) {
      c.innerHTML = '<div class="card-h"><h3>Engel özellikleri</h3></div><div class="prop">' +
        '<label>Malzeme<select id="p-mat">' + matOptions() + '</select></label>' +
        '<label>Kalınlık<select id="p-kal">' + kalOptions() + '</select></label>' +
        '<div class="meta">Uzunluk: <b>' + fmt(Math.hypot(w.x2 - w.x1, w.y2 - w.y1)) + ' m</b><br>Tek geçiş zayıflatması: <b>' + fmt(AA.MATERIALS[w.mat].db * AA.THICK[w.kal].k) + ' dB</b></div></div>';
      $('#p-mat').value = w.mat; $('#p-kal').value = w.kal;
      $('#p-mat').onchange = function () { w.mat = this.value; S.preset = 'ozel'; save(); renderHarita(); };
      $('#p-kal').onchange = function () { w.kal = this.value; S.preset = 'ozel'; save(); renderHarita(); };
    } else {
      const p = AA.PRESETS[S.preset];
      c.innerHTML = '<div class="card-h"><h3>Yerleşim</h3></div><div class="prop"><div class="meta"><b>' + (p ? p.ad : 'Özel yerleşim') + '</b><br>' + (p ? p.aciklama : 'Hazır senaryodan türetilmiş, düzenlenmiş yerleşim.') +
        '<br><br>Düğüm: <b>' + S.net.nodes.length + '</b> · Engel: <b>' + S.net.walls.length + '</b><br>Planlanan yol: <b>' + ((planRoute() || []).map(nodeName).join(' → ') || 'yok') + '</b></div>' +
        '<p class="muted">Bir düğüme veya duvara tıklayarak özelliklerini düzenleyin.</p></div>';
    }
  }
  function renderLinks() {
    const act = S.net.nodes.filter(function (n) { return n.aktif !== false; });
    const rows = [];
    for (let i = 0; i < act.length; i++) for (let j = i + 1; j < act.length; j++) {
      const l = AA.link(act[i], act[j], S.net.walls, S.cfg);
      rows.push([act[i].ad + ' ↔ ' + act[j].ad, fmt(l.d), l.walls, fmt(l.rssi), pdrPill(l.pHop * 100)]);
    }
    $('#linkTable').innerHTML = table([{ t: 'Bağlantı' }, { t: 'm', num: 1 }, { t: 'Engel', num: 1 }, { t: 'RSSI', num: 1 }, { t: 'Başarı', num: 1 }], rows);
  }
  function matOptions() { return Object.keys(AA.MATERIALS).map(function (k) { return '<option value="' + k + '">' + AA.MATERIALS[k].ad + '</option>'; }).join(''); }
  function kalOptions() { return Object.keys(AA.THICK).map(function (k) { return '<option value="' + k + '">' + AA.THICK[k].ad + '</option>'; }).join(''); }
  function topoOptions() { return Object.keys(AA.TOPOLOGIES).map(function (k) { return '<option value="' + k + '">' + AA.TOPOLOGIES[k] + '</option>'; }).join(''); }

  // ---------- SİMÜLASYON ----------
  const CFG_FIELDS = ['txDbm', 'sf', 'bw', 'payload', 'retries', 'n', 'sigma', 'girisim', 'paket', 'aralik', 'yonlendirme', 'tohum'];
  const OUT = { txDbm: function (v) { return v + ' dBm (' + fmt(Math.pow(10, v / 10), 1) + ' mW)'; }, n: function (v) { return fmt(v, 1); }, sigma: function (v) { return fmt(v, 1) + ' dB'; }, girisim: function (v) { return '%' + fmt(v, 1); } };
  function bindCfg() {
    CFG_FIELDS.forEach(function (k) {
      const e = $('#c-' + k);
      e.addEventListener('input', function () {
        S.cfg[k] = k === 'yonlendirme' ? e.value : Number(e.value);
        if (OUT[k]) $('#o-' + k).textContent = OUT[k](S.cfg[k]);
        duty(); save();
      });
    });
  }
  function fillCfg() {
    CFG_FIELDS.forEach(function (k) { $('#c-' + k).value = S.cfg[k]; if (OUT[k]) $('#o-' + k).textContent = OUT[k](S.cfg[k]); });
    duty();
  }
  function duty() {
    const air = AA.airtime(S.cfg.sf, S.cfg.bw, S.cfg.payload, S.cfg.cr);
    const d = (air / S.cfg.aralik) * 100;
    const b = $('#dutyBox');
    b.className = 'duty' + (d > 1 ? ' warn' : '');
    b.innerHTML = 'Paket havada kalma süresi: <b>' + fmt(air, 1) + ' ms</b><br>Kaynak görev döngüsü: <b>%' + fmt(d, 2) + '</b> ' + (d > 1 ? '— %1 sınırını aşıyor, gönderim aralığını artırın' : '— %1 sınırı içinde');
  }
  function renderFails() {
    const host = $('#failList');
    const opts = function (sel) { return '<option value="">— düğüm seçin —</option>' + S.net.nodes.map(function (n) { return '<option value="' + n.id + '"' + (n.id === sel ? ' selected' : '') + '>' + esc(n.ad) + '</option>'; }).join(''); };
    host.innerHTML = S.senaryo.ariza.map(function (f, i) {
      return '<div class="failrow"><label>Düğüm<select data-i="' + i + '" data-k="dugum">' + opts(f.dugum) + '</select></label><label>Paketten itibaren<input type="number" min="0" data-i="' + i + '" data-k="baslangic" value="' + f.baslangic + '"></label><label>Geri dönüş (ops.)<input type="number" min="0" data-i="' + i + '" data-k="bitis" value="' + (f.bitis == null ? '' : f.bitis) + '" placeholder="yok"></label><button data-rm="' + i + '" title="Kaldır">✕</button></div>';
    }).join('') || '<p class="muted" style="margin:0 0 8px">Tanımlı kesinti yok. Bir düğümün test sırasında enerjisinin kesilmesini canlandırmak için ekleyin.</p>';
    $$('[data-k]', host).forEach(function (e) {
      e.onchange = function () {
        const f = S.senaryo.ariza[+e.dataset.i];
        f[e.dataset.k] = e.dataset.k === 'dugum' ? e.value : (e.value === '' ? null : Number(e.value));
        save();
      };
    });
    $$('[data-rm]', host).forEach(function (b) { b.onclick = function () { S.senaryo.ariza.splice(+b.dataset.rm, 1); save(); renderFails(); }; });
  }

  let anim = null;
  function renderSim() {
    fillCfg(); renderFails();
    if (!anim || !anim.running) {
      const route = planRoute();
      anim = anim || {};
      anim.svg = AA.drawMap($('#simMap'), S.net, S.cfg, { route: route });
      $('#lv-path').textContent = route ? route.map(nodeName).join(' → ') : 'Yol yok';
    }
  }
  function startRun(instant) {
    if (anim && anim.running) return;
    const res = AA.simulate(S.net, S.cfg, S.senaryo);
    if (res.hata) { toast(res.hata); return; }
    const p = AA.PRESETS[S.preset];
    const run = {
      id: 'r' + Date.now(), ad: 'Çalıştırma ' + (S.runs.length + 1) + ' — ' + (p ? p.ad : 'Özel yerleşim'), tarih: stamp(), yerlesim: p ? p.ad : 'Özel yerleşim',
      cfg: Object.assign({}, S.cfg), senaryo: JSON.parse(JSON.stringify(S.senaryo)), net: JSON.parse(JSON.stringify(S.net)),
      packets: res.packets, ozet: res.ozet, events: res.events, forward: res.forward, toparlanma: res.toparlanma, airtime: res.airtime
    };
    const log = $('#simLog'); log.innerHTML = '';
    const evAt = {}; res.events.forEach(function (e) { (evAt[e.paket] = evAt[e.paket] || []).push(e); });
    let i = 0, ok = 0;
    function line(cls, t) { const d = document.createElement('div'); d.className = cls; d.textContent = t; log.appendChild(d); log.scrollTop = log.scrollHeight; }
    function finish() {
      anim.running = false;
      S.last = run; S.runs.push(run); if (S.runs.length > 30) S.runs.shift(); save();
      $('#simStart').disabled = false; $('#simPause').disabled = true; $('#simInstant').disabled = false;
      $('#simStatus').textContent = 'Tamamlandı · teslim oranı %' + fmt(run.ozet.pdr);
      line('info', '■ Test tamamlandı: ' + run.ozet.alinan + '/' + run.ozet.gonderilen + ' paket teslim edildi (%' + fmt(run.ozet.pdr) + ')');
      toast('Simülasyon tamamlandı. Analiz ekranında ayrıntıları inceleyin.');
    }
    function stepUI(pk) {
      if (pk.basarili) ok++;
      $('#lv-sent').textContent = i; $('#lv-ok').textContent = ok; $('#lv-bad').textContent = i - ok;
      $('#lv-pdr').textContent = '%' + fmt((ok / i) * 100);
      $('#lv-lat').textContent = pk.basarili ? fmt(pk.gecikme, 0) + ' ms' : 'kayıp';
      $('#lv-path').textContent = pk.yol.length ? pk.yol.map(nodeName).join(' → ') : 'Yol yok';
      $('#simBar').style.width = (i / res.packets.length) * 100 + '%';
    }
    (evAt[0] || []).forEach(function (e) { line('info', '• ' + e.metin); });
    if (instant) {
      res.packets.forEach(function (pk, k) {
        (k > 0 ? evAt[k] || [] : []).forEach(function (e) { line(e.tip === 'ariza' ? 'ev' : 'info', '⚑ [#' + (k + 1) + '] ' + e.metin); });
        i = k + 1; stepUI(pk);
      });
      const route = res.packets.length ? res.packets[res.packets.length - 1].yol : null;
      const failed = {}; (S.senaryo.ariza || []).forEach(function (f) { if (f.dugum && (f.bitis == null || f.bitis > res.packets.length)) failed[f.dugum] = true; });
      AA.drawMap($('#simMap'), S.net, S.cfg, { route: route, failed: failed });
      line('info', '… ' + res.packets.length + ' paket anında hesaplandı');
      anim = { running: false };
      finish(); return;
    }
    anim = { running: true, paused: false };
    $('#simStart').disabled = true; $('#simPause').disabled = false; $('#simInstant').disabled = true;
    let lastKey = '';
    function next() {
      if (!anim.running) return;
      if (anim.paused) { anim.wait = next; return; }
      if (i >= res.packets.length) { finish(); return; }
      const pk = res.packets[i];
      (i > 0 ? evAt[i] || [] : []).forEach(function (e) { line(e.tip === 'ariza' ? 'ev' : 'info', '⚑ [#' + (i + 1) + '] ' + e.metin); });
      const failed = {}; (S.senaryo.ariza || []).forEach(function (f) { if (f.dugum && i >= f.baslangic && (f.bitis == null || i < f.bitis)) failed[f.dugum] = true; });
      const key = pk.yol.join() + '|' + Object.keys(failed).join();
      if (key !== lastKey) { anim.svg = AA.drawMap($('#simMap'), S.net, S.cfg, { route: pk.yol, failed: failed }); lastKey = key; }
      i++;
      const speed = Number($('#simSpeed').value);
      const hopMs = 560 / speed;
      $('#simStatus').textContent = 'Paket ' + i + ' / ' + res.packets.length;
      const upTo = pk.basarili ? pk.yol.length - 2 : (pk.kayipAtlama != null ? pk.kayipAtlama : 0);
      AA.animatePacket(anim.svg, S.net, pk.yol, upTo, pk.basarili, hopMs, function () {
        line(pk.basarili ? 'ok' : 'bad', (pk.basarili ? '✔' : '✖') + ' Paket #' + pk.no + (pk.basarili ? ' teslim · ' + fmt(pk.gecikme, 0) + ' ms · ' + pk.atlama + ' atlama · RSSI ' + fmt(pk.rssi) + ' dBm' : ' kayıp · ' + (pk.kayipYeri || '')));
        stepUI(pk);
        setTimeout(next, 120 / speed);
      });
    }
    next();
  }

  // ---------- ANALİZ ----------
  function renderAnaliz() {
    const r = S.last;
    $('#analizEmpty').style.display = r ? 'none' : '';
    $('#analizBody').style.display = r ? '' : 'none';
    if (!r) return;
    const o = r.ozet;
    const rec = (r.toparlanma || [])[0];
    $('#anKpis').innerHTML =
      kpi('Gönderilen paket', o.gonderilen, r.cfg.aralik + ' ms aralıkla') +
      kpi('Teslim edilen', o.alinan, '%' + fmt(o.pdr) + ' teslim oranı', 'ok') +
      kpi('Paket kaybı', '%' + fmt(o.kayip), (o.gonderilen - o.alinan) + ' paket', o.kayip > 10 ? 'bad' : '') +
      kpi('Ortalama gecikme', fmt(o.ortGecikme, 0) + ' ms', 'en az ' + fmt(o.minGecikme, 0) + ' · en çok ' + fmt(o.maxGecikme, 0)) +
      kpi('Ortalama RSSI / SNR', fmt(o.ortRssi, 1), 'dBm · SNR ' + fmt(o.ortSnr, 1) + ' dB') +
      (rec ? kpi('Kesinti sonrası', rec.durum === 'Toparlandı' ? fmt(rec.sure / 1000, 1) + ' sn' : rec.durum, rec.durum === 'Toparlandı' ? rec.paket + ' paket içinde toparlandı' : nodeName(rec.dugum), rec.durum === 'Toparlanamadı' ? 'bad' : '') : kpi('Ortalama atlama', fmt(o.ortAtlama), 'düğüm arası geçiş'));
    AA.stripChart($('#anStrip'), r.packets);
    AA.lineChart($('#anLat'), { series: [{ name: 'Gecikme', color: AA.SERIES[0], points: r.packets.map(function (p) { return [p.no, p.basarili ? p.gecikme : null]; }) }], unit: ' ms', xLabel: 'Paket numarası', xName: 'Paket', yLabel: 'Gecikme (ms)' });
    const roll = r.packets.map(function (p, i) { const w = r.packets.slice(Math.max(0, i - 9), i + 1); return [p.no, (w.filter(function (x) { return x.basarili; }).length / w.length) * 100]; });
    AA.lineChart($('#anRoll'), { series: [{ name: 'Teslim oranı', color: AA.SERIES[2], points: roll }], unit: '%', yMin: 0, yMax: 100, xLabel: 'Paket numarası', xName: 'Paket', yLabel: 'Teslim oranı (%)' });
    const fk = Object.keys(r.forward || {});
    if (fk.length) AA.barChart($('#anFwd'), { categories: fk.map(function (k) { return (r.net.nodes.find(function (n) { return n.id === k; }) || {}).ad || k; }), series: [{ name: 'İletilen paket', color: AA.SERIES[2], values: fk.map(function (k) { return r.forward[k]; }) }], labels: true, yLabel: 'Paket', height: 240 });
    else $('#anFwd').innerHTML = '<div class="empty">Bu yerleşimde aktarım düğümü yok; tüm paketler doğrudan iletildi.</div>';
    let h = '';
    if (r.toparlanma && r.toparlanma.length) {
      h += table([{ t: 'Düğüm' }, { t: 'Durum' }, { t: 'Etkilenen paket', num: 1 }, { t: 'Toparlanma', num: 1 }], r.toparlanma.map(function (t) {
        return [esc((r.net.nodes.find(function (n) { return n.id === t.dugum; }) || {}).ad || t.dugum), '<span class="pill ' + (t.durum === 'Toparlandı' ? 'ok' : t.durum === 'Toparlanamadı' ? 'bad' : 'warn') + '">' + t.durum + '</span>', t.paket, t.sure != null ? fmt(t.sure / 1000, 1) + ' sn' : '—'];
      }));
    } else h += '<p class="muted">Bu çalıştırmada düğüm kesintisi tanımlanmadı.</p>';
    h += '<h4 class="ch" style="margin-top:14px">Olaylar</h4>' + table([{ t: 'Paket', num: 1 }, { t: 'Olay' }], (r.events || []).map(function (e) { return ['#' + (e.paket + (e.paket ? 0 : 1)), esc(e.metin)]; }));
    $('#anRec').innerHTML = h;
    $('#anTable').innerHTML = table([{ t: '#', num: 1 }, { t: 'Zaman (sn)', num: 1 }, { t: 'Durum' }, { t: 'Gecikme (ms)', num: 1 }, { t: 'Atlama', num: 1 }, { t: 'RSSI', num: 1 }, { t: 'SNR', num: 1 }, { t: 'Yol / kayıp yeri' }],
      r.packets.map(function (p) {
        const nm = function (id) { return (r.net.nodes.find(function (n) { return n.id === id; }) || {}).ad || id; };
        return [p.no, fmt(p.t / 1000, 1), p.basarili ? '<span class="pill ok">Teslim</span>' : '<span class="pill bad">Kayıp</span>', p.basarili ? fmt(p.gecikme, 0) : '—', p.atlama, p.basarili ? fmt(p.rssi) : '—', p.basarili ? fmt(p.snr) : '—', p.basarili ? p.yol.map(nm).join(' → ') : esc(p.kayipYeri || '')];
      }));
  }

  // ---------- KARŞILAŞTIRMA ----------
  function checks(host, title, obj, sel, name) {
    host.innerHTML = '<span class="ttl">' + title + '</span>' + Object.keys(obj).map(function (k) { return '<label><input type="checkbox" name="' + name + '" value="' + k + '"' + (sel.indexOf(k) >= 0 ? ' checked' : '') + ' hidden>' + (obj[k].ad || obj[k]) + '</label>'; }).join('');
  }
  function renderKars() {
    if (!$('#m-mats').innerHTML) {
      checks($('#m-mats'), 'Malzemeler', AA.MATERIALS, ['ahsap', 'tugla', 'beton', 'metal'], 'mm');
      checks($('#m-topos'), 'Ağ yapıları', AA.TOPOLOGIES, Object.keys(AA.TOPOLOGIES), 'mt');
      $('#m-kal').innerHTML = kalOptions(); $('#m-kal').value = 'orta';
      $('#s-mat').innerHTML = matOptions(); $('#s-mat').value = 'doseme';
    }
    if (S.matris) drawMatrix(); else runMatrix();
    if (S.sweep) drawSweep(); else runSweep();
  }
  function runMatrix() {
    const mats = $$('input[name=mm]:checked').map(function (e) { return e.value; });
    const topos = $$('input[name=mt]:checked').map(function (e) { return e.value; });
    if (!mats.length || !topos.length) { toast('En az bir malzeme ve bir ağ yapısı seçin.'); return; }
    const mesafe = Number($('#m-mesafe').value), duvar = Number($('#m-duvar').value), kal = $('#m-kal').value;
    const cfg = Object.assign({}, S.cfg, { paket: Number($('#m-paket').value), yonlendirme: $('#m-yon').value });
    const rows = [];
    topos.forEach(function (t) { mats.forEach(function (m) {
      const net = AA.corridor({ topo: t, mesafe: mesafe, duvar: duvar, malzeme: m, kalinlik: kal });
      rows.push({ topo: t, mat: m, mesafe: mesafe, duvar: duvar, kal: kal, o: AA.simulate(net, cfg, {}).ozet });
    }); });
    S.matris = { rows: rows, mats: mats, topos: topos }; save(); drawMatrix();
  }
  function drawMatrix() {
    const M = S.matris;
    const ser = function (key) { return M.topos.map(function (t) { return { name: AA.TOPOLOGIES[t], color: AA.SERIES[Object.keys(AA.TOPOLOGIES).indexOf(t)], values: M.mats.map(function (m) { const r = M.rows.find(function (x) { return x.topo === t && x.mat === m; }); return r ? r.o[key] : null; }) }; }); };
    const cats = M.mats.map(function (m) { return AA.MATERIALS[m].ad; });
    AA.barChart($('#mPdr'), { categories: cats, series: ser('pdr'), unit: '%', max: 100, yLabel: 'Teslim oranı (%)' });
    AA.barChart($('#mLat'), { categories: cats, series: ser('ortGecikme'), unit: ' ms', yLabel: 'Gecikme (ms)' });
    $('#mTable').innerHTML = table([{ t: 'Ağ yapısı' }, { t: 'Malzeme' }, { t: 'Mesafe', num: 1 }, { t: 'Engel', num: 1 }, { t: 'Teslim', num: 1 }, { t: 'Kayıp', num: 1 }, { t: 'Ort. gecikme', num: 1 }, { t: 'Ort. RSSI', num: 1 }],
      M.rows.map(function (r) { return [AA.TOPOLOGIES[r.topo], AA.MATERIALS[r.mat].ad, r.mesafe + ' m', r.duvar + ' × ' + AA.THICK[r.kal].ad.toLowerCase(), pdrPill(r.o.pdr), '%' + fmt(r.o.kayip), r.o.ortGecikme != null ? fmt(r.o.ortGecikme, 0) + ' ms' : '—', r.o.ortRssi != null ? fmt(r.o.ortRssi) + ' dBm' : '—']; }));
  }
  function runSweep() {
    const mat = $('#s-mat').value, duvar = Number($('#s-duvar').value), max = Number($('#s-max').value), step = Math.max(1, Number($('#s-step').value));
    const cfg = Object.assign({}, S.cfg, { paket: 100, yonlendirme: 'sabit' });
    const topos = ['dogrudan', 'role1', 'role2'];
    const out = topos.map(function (t) {
      const pts = [], rs = [];
      for (let d = step; d <= max; d += step) {
        const o = AA.simulate(AA.corridor({ topo: t, mesafe: d, duvar: duvar, malzeme: mat }), cfg, {}).ozet;
        pts.push([d, o.pdr]); rs.push([d, o.ortRssi]);
      }
      return { t: t, pdr: pts, rssi: rs };
    });
    S.sweep = { mat: mat, duvar: duvar, out: out }; save(); drawSweep();
  }
  function drawSweep() {
    const W = S.sweep;
    AA.lineChart($('#sPdr'), { series: W.out.map(function (o) { return { name: AA.TOPOLOGIES[o.t], color: AA.SERIES[Object.keys(AA.TOPOLOGIES).indexOf(o.t)], points: o.pdr }; }), unit: '%', yMin: 0, yMax: 100, xLabel: 'Kaynak–merkez mesafesi (m)', xName: 'Mesafe', xUnit: ' m', yLabel: 'Teslim (%)', height: 280 });
    let mn = 0; W.out.forEach(function (o) { o.rssi.forEach(function (p) { if (p[1] != null) mn = Math.min(mn, p[1]); }); });
    AA.lineChart($('#sRssi'), { series: W.out.map(function (o) { return { name: AA.TOPOLOGIES[o.t], color: AA.SERIES[Object.keys(AA.TOPOLOGIES).indexOf(o.t)], points: o.rssi }; }), unit: ' dBm', yMin: Math.floor(mn / 10) * 10, yMax: -40, xLabel: 'Kaynak–merkez mesafesi (m)', xName: 'Mesafe', xUnit: ' m', yLabel: 'RSSI (dBm)', height: 280 });
  }

  // ---------- ÖLÇÜM ----------
  const SAMPLE = 'deney;topoloji;malzeme;engel_sayisi;mesafe_m;gonderilen;alinan;ort_gecikme_ms;ort_rssi_dbm;ort_snr_db\n' +
    'D1;dogrudan;karton;1;10;100;100;71;-63,5;44,8\nD2;dogrudan;ahsap;1;20;100;99;72;-77,9;30,2\nD3;dogrudan;tugla;2;20;100;96;78;-93,1;15,4\nD4;dogrudan;beton;2;20;100;58;112;-109,6;-2,1\n' +
    'D5;role1;tugla;2;20;100;100;158;-74,2;34,0\nD6;role1;beton;2;20;100;95;164;-89,8;18,7\nD7;role2;beton;2;30;100;97;249;-83,0;25,1\nD8;dogrudan;beton;3;30;100;31;121;-117,4;-6,8\n' +
    'D9;role1;beton;3;30;100;84;176;-104,0;5,2\nD10;paralel;beton;3;30;100;86;171;-103,1;6,0';
  function parseCsv(txt) {
    txt = txt.replace(/^\ufeff/, '').trim();
    const lines = txt.split(/\r?\n/).filter(function (l) { return l.trim(); });
    if (lines.length < 2) throw new Error('Dosyada veri satırı bulunamadı.');
    const sep = lines[0].indexOf(';') >= 0 ? ';' : lines[0].indexOf('\t') >= 0 ? '\t' : ',';
    const split = function (l) { const out = []; let cur = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { out.push(cur); cur = ''; } else cur += ch; } out.push(cur); return out.map(function (s) { return s.trim(); }); };
    const norm = function (s) { return s.toLowerCase().replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''); };
    const head = split(lines[0]).map(norm);
    const col = function (names) { for (const n of names) { const i = head.indexOf(n); if (i >= 0) return i; } for (const n of names) { const i = head.findIndex(function (h) { return h.indexOf(n) === 0; }); if (i >= 0) return i; } return -1; };
    const C = { ad: col(['deney', 'ad', 'senaryo']), topo: col(['topoloji', 'ag', 'yapi']), mat: col(['malzeme', 'engel', 'engel_turu']), duvar: col(['engel_sayisi', 'duvar_sayisi', 'duvar']), mesafe: col(['mesafe_m', 'mesafe']), gon: col(['gonderilen', 'gonderilen_paket']), al: col(['alinan', 'alinan_paket', 'basarili']), gec: col(['ort_gecikme_ms', 'gecikme_ms', 'gecikme']), rssi: col(['ort_rssi_dbm', 'rssi']), snr: col(['ort_snr_db', 'snr']) };
    if (C.gon < 0 || C.al < 0) throw new Error('"gonderilen" ve "alinan" sütunları zorunludur.');
    const num = function (v) { if (v == null || v === '') return null; const n = Number(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
    const topoMap = { dogrudan: 'dogrudan', direkt: 'dogrudan', tek: 'dogrudan', role1: 'role1', '1role': 'role1', role2: 'role2', '2role': 'role2', paralel: 'paralel' };
    return lines.slice(1).map(function (l, i) {
      const c = split(l);
      const g = function (k) { return C[k] >= 0 ? c[C[k]] : ''; };
      const t = norm(g('topo')).replace(/_/g, '');
      const m = norm(g('mat'));
      return { id: 'm' + Date.now() + i, ad: g('ad') || ('Ölçüm ' + (i + 1)), topo: topoMap[t] || 'dogrudan', mat: AA.MATERIALS[m] ? m : 'tugla', duvar: num(g('duvar')) || 0, mesafe: num(g('mesafe')) || 10, gon: num(g('gon')), al: num(g('al')), gec: num(g('gec')), rssi: num(g('rssi')), snr: num(g('snr')) };
    }).filter(function (r) { return r.gon > 0 && r.al != null; });
  }
  function importText(txt) {
    try { const rows = parseCsv(txt); S.olcumler = S.olcumler.concat(rows); save(); renderOlcum(); toast(rows.length + ' ölçüm kaydı içe aktarıldı.'); }
    catch (e) { toast('İçe aktarılamadı: ' + e.message); }
  }
  function renderOlcum() {
    if (!$('#f-topo').innerHTML) { $('#f-topo').innerHTML = topoOptions(); $('#f-mat').innerHTML = matOptions(); $('#f-mat').value = 'tugla'; }
    $('#measCount').textContent = S.olcumler.length + ' kayıt';
    if (!S.olcumler.length) { $('#measTable').innerHTML = '<div class="empty">Henüz ölçüm kaydı yok. CSV dosyası yükleyin veya elle ekleyin.</div>'; return; }
    $('#measTable').innerHTML = table([{ t: 'Deney' }, { t: 'Ağ yapısı' }, { t: 'Malzeme' }, { t: 'Engel', num: 1 }, { t: 'Mesafe', num: 1 }, { t: 'Gönderilen', num: 1 }, { t: 'Alınan', num: 1 }, { t: 'Teslim', num: 1 }, { t: 'Kayıp', num: 1 }, { t: 'Gecikme', num: 1 }, { t: 'RSSI', num: 1 }, { t: '' }],
      S.olcumler.map(function (m) { const p = (m.al / m.gon) * 100; return [esc(m.ad) + ' <span class="tag meas">Ölçüm</span>', AA.TOPOLOGIES[m.topo], AA.MATERIALS[m.mat].ad, m.duvar, fmt(m.mesafe) + ' m', m.gon, m.al, pdrPill(p), '%' + fmt(100 - p), m.gec != null ? fmt(m.gec, 0) + ' ms' : '—', m.rssi != null ? fmt(m.rssi) + ' dBm' : '—', '<button class="icon-btn" data-dm="' + m.id + '" title="Sil">✕</button>']; }));
    $$('[data-dm]').forEach(function (b) { b.onclick = function () { S.olcumler = S.olcumler.filter(function (x) { return x.id !== b.dataset.dm; }); save(); renderOlcum(); }; });
  }

  // ---------- DOĞRULAMA ----------
  function compare() {
    return S.olcumler.map(function (m) {
      const cfg = Object.assign({}, S.cfg, { paket: Math.min(1000, m.gon), yonlendirme: m.topo === 'paralel' ? 'otomatik' : 'sabit' });
      const s = AA.simulate(AA.corridor({ topo: m.topo, mesafe: m.mesafe, duvar: m.duvar, malzeme: m.mat }), cfg, {}).ozet;
      return { m: m, s: s, mp: (m.al / m.gon) * 100, sp: s.pdr };
    });
  }
  function renderDog() {
    const c = compare();
    $('#dogEmpty').style.display = c.length ? 'none' : '';
    $('#dogBody').style.display = c.length ? '' : 'none';
    if (!c.length) return;
    const mae = c.reduce(function (a, r) { return a + Math.abs(r.sp - r.mp); }, 0) / c.length;
    const lat = c.filter(function (r) { return r.m.gec != null && r.s.ortGecikme != null; });
    const latErr = lat.length ? lat.reduce(function (a, r) { return a + Math.abs(r.s.ortGecikme - r.m.gec); }, 0) / lat.length : null;
    const rs = c.filter(function (r) { return r.m.rssi != null && r.s.ortRssi != null; });
    const rssiErr = rs.length ? rs.reduce(function (a, r) { return a + Math.abs(r.s.ortRssi - r.m.rssi); }, 0) / rs.length : null;
    const within = c.filter(function (r) { return Math.abs(r.sp - r.mp) <= 10; }).length;
    $('#dogKpis').innerHTML = kpi('Karşılaştırılan deney', c.length, 'ölçüm kaydı') + kpi('Teslim oranı ort. mutlak fark', fmt(mae) + ' puan', 'ölçüm ile tahmin arasında') +
      kpi('±10 puan içinde', within + ' / ' + c.length, 'deney koşulu', within / c.length >= 0.7 ? 'ok' : '') + kpi('Gecikme ort. fark', latErr != null ? fmt(latErr, 0) + ' ms' : '—') + kpi('RSSI ort. fark', rssiErr != null ? fmt(rssiErr) + ' dB' : '—');
    AA.barChart($('#dogBar'), { categories: c.map(function (r) { return r.m.ad; }), series: [{ name: 'Ölçüm', color: AA.SERIES[1], values: c.map(function (r) { return r.mp; }) }, { name: 'Tahmin', color: AA.SERIES[0], values: c.map(function (r) { return r.sp; }) }], unit: '%', max: 100, yLabel: 'Teslim oranı (%)' });
    AA.scatterChart($('#dogSc'), c.map(function (r) { return { x: r.mp, y: r.sp, label: r.m.ad + ' · ' + AA.TOPOLOGIES[r.m.topo] + ' · ' + AA.MATERIALS[r.m.mat].ad, color: AA.SERIES[0] }; }), { unit: '%', xLabel: 'Ölçülen teslim oranı (%)', yLabel: 'Tahmin (%)' });
    $('#dogTable').innerHTML = table([{ t: 'Deney' }, { t: 'Ağ yapısı' }, { t: 'Koşul' }, { t: 'Ölçülen teslim', num: 1 }, { t: 'Tahmin teslim', num: 1 }, { t: 'Fark', num: 1 }, { t: 'Ölçülen gecikme', num: 1 }, { t: 'Tahmin gecikme', num: 1 }, { t: 'Ölçülen RSSI', num: 1 }, { t: 'Tahmin RSSI', num: 1 }],
      c.map(function (r) { const d = r.sp - r.mp; return [esc(r.m.ad), AA.TOPOLOGIES[r.m.topo], AA.MATERIALS[r.m.mat].ad + ' · ' + r.m.duvar + ' engel · ' + fmt(r.m.mesafe) + ' m', '%' + fmt(r.mp) + ' <span class="tag meas">Ölçüm</span>', '%' + fmt(r.sp) + ' <span class="tag est">Tahmin</span>', '<span class="pill ' + (Math.abs(d) <= 10 ? 'ok' : Math.abs(d) <= 25 ? 'warn' : 'bad') + '">' + (d > 0 ? '+' : '') + fmt(d) + '</span>', r.m.gec != null ? fmt(r.m.gec, 0) + ' ms' : '—', fmt(r.s.ortGecikme, 0) + ' ms', r.m.rssi != null ? fmt(r.m.rssi) : '—', fmt(r.s.ortRssi)]; }));
  }

  // ---------- KAYITLAR ----------
  function renderKayit() { runList($('#runList'), 100); }
  function renderYardim() {
    $('#matTable').innerHTML = table([{ t: 'Malzeme' }, { t: 'İnce', num: 1 }, { t: 'Orta', num: 1 }, { t: 'Kalın', num: 1 }], Object.keys(AA.MATERIALS).map(function (k) { const m = AA.MATERIALS[k]; return ['<i class="lg-dot" style="background:' + m.renk + '"></i>' + m.ad, fmt(m.db * 0.6) + ' dB', fmt(m.db) + ' dB', fmt(m.db * 1.6) + ' dB']; }));
  }

  // ---------- Başlatma ----------
  function init() {
    load();
    $$('#nav a').forEach(function (a) { a.onclick = function () { go(a.dataset.view); }; });
    document.addEventListener('click', function (e) { const g = e.target.closest('[data-go]'); if (g) go(g.dataset.go); });
    $('#hamb').onclick = function () { $('.side').classList.toggle('open'); };
    $('#quickRun').onclick = function () { go('simulasyon'); setTimeout(function () { startRun(false); }, 150); };

    // Harita araçları
    $('#wallMat').innerHTML = matOptions(); $('#wallMat').value = 'tugla';
    $('#wallKal').innerHTML = kalOptions(); $('#wallKal').value = 'orta';
    $('#presetSel').innerHTML = '<option value="">Hazır senaryo yükle…</option>' + Object.keys(AA.PRESETS).map(function (k) { return '<option value="' + k + '">' + AA.PRESETS[k].ad + '</option>'; }).join('');
    $('#presetSel').onchange = function () {
      if (!this.value) return;
      S.net = AA.preset(this.value); S.preset = this.value; selected = null;
      S.senaryo.ariza = this.value === 'paralel' ? [{ dugum: 'R1', baslangic: 40, bitis: null }] : [];
      this.value = ''; save(); renderHarita(); toast(AA.PRESETS[S.preset].ad + ' yüklendi.');
    };
    $$('#toolSeg button').forEach(function (b) {
      b.onclick = function () {
        tool = b.dataset.tool; $$('#toolSeg button').forEach(function (x) { x.classList.toggle('on', x === b); });
        $('#wallOpts').classList.toggle('show', tool === 'duvar');
        $('#toolHint').textContent = { sec: 'Düğümleri sürükleyerek taşıyın; bir öğeye tıklayıp özelliklerini düzenleyin.', dugum: 'Haritada bir noktaya tıklayarak aktarım düğümü ekleyin.', duvar: 'Basılı tutup sürükleyerek duvar çizin. Shift ile eğik çizgi.', sil: 'Silmek istediğiniz düğüme veya duvara tıklayın.' }[tool];
        renderHarita();
      };
    });
    ['#showLinks', '#showRoute', '#wallMat', '#wallKal'].forEach(function (s) { $(s).onchange = renderHarita; });

    // Simülasyon
    bindCfg();
    $('#addFail').onclick = function () { const r = S.net.nodes.find(function (n) { return n.rol === 'role'; }); S.senaryo.ariza.push({ dugum: r ? r.id : '', baslangic: Math.floor(S.cfg.paket / 2), bitis: null }); save(); renderFails(); };
    $('#simStart').onclick = function () { startRun(false); };
    $('#simInstant').onclick = function () { startRun(true); };
    $('#simPause').onclick = function () {
      if (!anim || !anim.running) return;
      anim.paused = !anim.paused; this.textContent = anim.paused ? 'Devam et' : 'Duraklat';
      if (!anim.paused && anim.wait) { const w = anim.wait; anim.wait = null; w(); }
    };
    $('#goAnaliz').onclick = function () { go('analiz'); };
    $('#anCsv').onclick = function () { exportData('paket', 'csv'); };
    $('#anXls').onclick = function () { exportData('paket', 'xls'); };

    // Karşılaştırma
    $('#m-run').onclick = runMatrix; $('#s-run').onclick = runSweep;
    $('#mCsv').onclick = function () { exportData('matris', 'csv'); };

    // Ölçüm
    const drop = $('#drop');
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { const f = e.dataTransfer.files[0]; if (f) f.text().then(importText); });
    $('#csvFile').onchange = function () { const f = this.files[0]; if (f) f.text().then(importText); this.value = ''; };
    $('#tplCsv').onclick = function () { download('olcum_sablonu.csv', '\ufeff' + SAMPLE.split('\n')[0] + '\nD1;dogrudan;tugla;1;10;100;;;;', 'text/csv;charset=utf-8'); };
    $('#loadSample').onclick = function () { importText(SAMPLE); };
    $('#clearMeas').onclick = function () { if (!S.olcumler.length) return; S.olcumler = []; save(); renderOlcum(); toast('Ölçüm kayıtları temizlendi.'); };
    $('#addMeas').onclick = function () {
      const v = function (id) { const x = $('#' + id).value; return x === '' ? null : Number(x); };
      const m = { id: 'm' + Date.now(), ad: $('#f-ad').value || ('Ölçüm ' + (S.olcumler.length + 1)), topo: $('#f-topo').value, mat: $('#f-mat').value, duvar: v('f-duvar') || 0, mesafe: v('f-mesafe') || 0, gon: v('f-gon'), al: v('f-al'), gec: v('f-gec'), rssi: v('f-rssi'), snr: v('f-snr') };
      if (!m.gon || m.al == null || m.al > m.gon) { toast('Gönderilen ve alınan paket sayılarını kontrol edin.'); return; }
      S.olcumler.push(m); save(); renderOlcum(); toast('Ölçüm kaydı eklendi.');
    };
    $('#dogCsv').onclick = function () { exportData('dogrulama', 'csv'); };
    $('#dogXls').onclick = function () { exportData('dogrulama', 'xls'); };

    // Kayıtlar
    $$('[data-exp]').forEach(function (b) { b.onclick = function () { exportData(b.dataset.exp, $('input[name=fmt]:checked').value); }; });
    $('#saveProj').onclick = function () { download('afetagi_proje.json', JSON.stringify(S, null, 1), 'application/json'); };
    $('#openProj').onchange = function () {
      const f = this.files[0]; if (!f) return;
      f.text().then(function (t) { try { const j = JSON.parse(t); if (!j.net) throw 0; S = Object.assign(fresh(), j); S.cfg = Object.assign(AA.defaultRadio(), j.cfg); save(); go('panel'); toast('Proje açıldı.'); } catch (e) { toast('Geçersiz proje dosyası.'); } });
      this.value = '';
    };
    $('#resetAll').onclick = function () { if (window.confirm('Tüm tasarım, ölçüm ve kayıtlar silinecek. Emin misiniz?')) { S = fresh(); save(); go('panel'); } };

    window.addEventListener('hashchange', function () { const v = location.hash.slice(1); if (v !== current) go(v); });
    go(location.hash.slice(1) || 'panel');
  }
  // Ekran görüntüsü/otomasyon için dış erişim
  AA.app = { go: go, run: startRun, state: function () { return S; }, importText: importText, runMatrix: runMatrix };
  document.addEventListener('DOMContentLoaded', init);
})();
