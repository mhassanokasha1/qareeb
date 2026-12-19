/* ===========================================================
   قريب — دليل طبي للقاهرة والجيزة
   Vanilla JS, no framework, no dependencies.
   =========================================================== */
(function () {
  'use strict';

  var TYPE_LABEL = {
    hospital: 'مستشفى', clinic: 'عيادة', lab: 'تحاليل', pharmacy: 'صيدلية',
    dental: 'أسنان', optics: 'بصريات', physio: 'علاج طبيعي', imaging: 'أشعة', other: 'مرفق طبي'
  };
  // narrow screens get a shorter word instead of a truncated one
  var TYPE_LABEL_SHORT = { physio: 'طبيعي', imaging: 'أشعة', other: 'مرفق' };

  var TYPE_ORDER = ['hospital', 'clinic', 'lab', 'pharmacy', 'dental', 'optics', 'physio', 'imaging', 'other'];
  var PAGE = 24;
  var NEAR_CHUNK = 60;   // cards built per scroll step in the long nearest list
  var DATA_V = '33';   // bump when the dataset is rebuilt

  var store = {
    list: [],
    loaded: 0,
    total: 0,
    ready: false,
    shards: 0,
    done: 0,
    byArea: {},
    hasNet: false,
    hasSrc: false,
    srcList: [],
    areaList: []
  };

  var state = {
    view: 'search',
    q: '',
    type: 'all',
    gov: '',
    area: '',
    spec: '',
    net: '',
    radius: 0,
    lang: (function(){ try { return localStorage.getItem('qareeb-lang') === 'en' ? 'en' : 'ar'; } catch(e){ return 'ar'; } })(),          // metres, from the distance select
    pulse: 'all',       // all | live  (kept for the emergency screen)
    ignoreText: false,
    autoType: null,
    src: '',
    limit: PAGE,
    pos: null,          // {lat,lng,label,approx}
    nearType: 'all',
    nearDist: 0,
    nearLimit: PAGE,
    nearSortMode: 'near',
    sort: 'relevance',   // relevance | near | az | phones
    fav: {}
  };


  // ---------- helpers ----------
  function $(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function norm(s) {
    return arDigits(String(s == null ? '' : s))
      .replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[\u0623\u0625\u0622\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/[\u0624\u0626]/g, '\u0621')
      .replace(/[.\u060C,()\[\]{}\-_\/\\\u061B:!?"'\u00AB\u00BB\u2013\u2014]/g, ' ')
      .replace(/\s+/g, ' ')
      .toLowerCase()
      .trim();
  }
  function num(n) { return Number(n).toLocaleString('en-US'); }
  function km(m) {
    if (!isFinite(m)) return '';
    if (m < 950) return Math.max(10, Math.round(m / 10) * 10) + ' م';
    return (m / 1000).toFixed(m < 10000 ? 1 : 0) + ' كم';
  }
  function haversine(a, b, c, d) {
    var R = 6371000, toR = Math.PI / 180;
    var dLat = (c - a) * toR, dLon = (d - b) * toR;
    var s1 = Math.sin(dLat / 2), s2 = Math.sin(dLon / 2);
    var h = s1 * s1 + Math.cos(a * toR) * Math.cos(c * toR) * s2 * s2;
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function phoneHref(p) {
    var d = String(p).replace(/[^\d+]/g, '');
    if (d.indexOf('+') > 0) d = d.replace(/\+/g, '');
    return 'tel:' + d;
  }
  function debounce(fn, ms) {
    var t;
    return function () {
      var a = arguments, self = this;
      clearTimeout(t);
      t = setTimeout(function () { fn.apply(self, a); }, ms);
    };
  }


  // ---------- phone normalisation ----------
  function normPhone(raw) {
    var d = String(raw == null ? '' : raw).replace(/\D/g, '');
    if (!d) return null;
    if (d.indexOf('0020') === 0) d = d.slice(2);
    if (d.indexOf('20') === 0 && d.length > 10) d = '0' + d.slice(2);
    if (d.length === 11 && /^01[0125]/.test(d)) return { href: 'tel:+20' + d.slice(1), label: d, kind: 'mobile' };
    if (d.length === 10 && /^1[0125]/.test(d)) return { href: 'tel:+20' + d, label: '0' + d, kind: 'mobile' };
    if (d.length === 10 && /^02/.test(d)) return { href: 'tel:+20' + d.slice(1), label: d, kind: 'landline' };
    if (d.length === 10 && /^2/.test(d)) return { href: 'tel:+20' + d, label: '0' + d, kind: 'landline' };
    if (d.length === 9 && /^[23]/.test(d)) return { href: 'tel:+20' + d, label: '0' + d, kind: 'landline' };
    if (d.length === 8 && /^[23]/.test(d)) return { href: 'tel:+202' + d, label: '02' + d, kind: 'landline' };
    if (d.length >= 3 && d.length <= 6) return { href: 'tel:' + d, label: d, kind: 'hotline' };
    return { href: null, label: d, kind: 'invalid' };
  }
  function firstDialable(list) {
    var arr = (list || []).filter(Boolean);
    for (var i = 0; i < arr.length; i++) if (arr[i].href && arr[i].kind !== 'hotline') return arr[i];
    for (var j = 0; j < arr.length; j++) if (arr[j].href) return arr[j];
    return null;
  }
  function arDigits(s) {
    return String(s == null ? '' : s).replace(/[\u0660-\u0669]/g, function (c) { return String(c.charCodeAt(0) - 0x0660); })
      .replace(/[\u06F0-\u06F9]/g, function (c) { return String(c.charCodeAt(0) - 0x06F0); });
  }

  var SYN = {
    'دكتور': ['طبيب'], 'دكتوره': ['طبيب'], 'د': ['طبيب'], 'دكتوراه': ['طبيب'],
    'مستوصف': ['عياده', 'مركز'], 'مركز': ['عياده'], 'مراكز': ['عياده'], 'عيادات': ['عياده'],
    'ضرس': ['اسنان'], 'حشو': ['اسنان'], 'عصب': ['اسنان'], 'تقويم': ['اسنان'], 'تنظيف': ['اسنان'], 'جلسه': ['اسنان'],
    'مختبر': ['معمل'], 'تحليل': ['معمل'], 'تحاليل': ['معمل'],
    'رنين': ['اشعه'], 'سونار': ['اشعه'], 'مقطعيه': ['اشعه'], 'اكس': ['اشعه'],
    'نظارات': ['بصريات'], 'عيون': ['بصريات', 'عيون'],
    'تمارين': ['علاج', 'طبيعي'], 'فيزيو': ['علاج', 'طبيعي'],
    'صيدليه': ['صيدليه'], 'صيدليات': ['صيدليه'],
    'مستشفي': ['مستشفي'], 'مستشفيات': ['مستشفي']
  };
  var TYPE_WORDS = {
    hospital: ['مستشفي', 'طبيب'],
    clinic: ['عياده', 'طبيب'],
    lab: ['معمل', 'تحاليل'],
    pharmacy: ['صيدليه'],
    dental: ['اسنان', 'طبيب', 'ضرس'],
    optics: ['بصريات', 'نظارات'],
    physio: ['علاج', 'طبيعي', 'فيزيو', 'فيزيوثيرابي', 'فيزيوثيرابى', 'pt', 'rehab'],
    imaging: ['اشعه', 'مركز', 'رنين', 'سونار', 'scan']
  };
  var STOP = { 'في': 1, 'فى': 1, 'من': 1, 'علي': 1, 'على': 1, 'الى': 1, 'إلى': 1, 'عن': 1, 'و': 1, 'ب': 1, 'ال': 1,
    'مع': 1, 'قريب': 1, 'جنب': 1, 'عند': 1, 'حد': 1, 'فين': 1, 'ايه': 1, 'اللي': 1, 'اللى': 1, 'عايز': 1 };

  // ---------- data ----------
  function prep(o) {
    var name = (o.name || '').trim();
    if (!name) return null;
    var phones = o.phones || o.phone || [];
    if (typeof phones === 'string') phones = [phones];
    phones = phones.map(function (p) {
      if (p && typeof p === 'object') {
        if (p.ok === false || !p.n) return null;
        return { n: String(p.n).trim(), kind: p.kind || 'unknown' };
      }
      return { n: String(p).trim(), kind: 'unknown' };
    }).filter(function (p) { return p && p.n; });
    var flags = [];
    var rawType = String(o.type || '').toLowerCase().trim();
    // the same kind of place can arrive under two names; both mean radiology
    if (rawType === 'radiology') rawType = 'imaging';
    if (TYPE_LABEL[rawType] === undefined) flags.push('type');
    var type = rawType;
    if (TYPE_LABEL[type] === undefined) type = 'clinic';
    var lat = typeof o.lat === 'number' ? o.lat : parseFloat(o.lat);
    var lng = typeof o.lng === 'number' ? o.lng : parseFloat(o.lng);
    if (!isFinite(lat) || !isFinite(lng)) { lat = null; lng = null; }
    var pos = (o.pos === 'exact' || o.pos === 'approx' || o.pos === 'street') ? o.pos : (lat === null ? 'none' : 'exact');
    if (lat === null) pos = 'none';
    if (!(o.governorate || o.gov)) flags.push('gov');
    if (!(o.area || '').trim()) flags.push('area');
    var rec = {
      id: String(o.id || ''),
      name: name,
      name_en: (o.name_en || '').trim(),
      type: type,
      specialty: (o.specialty || '').trim(),
      address: (o.address || '').trim(),
      area: (o.area || '').trim(),
      gov: (o.governorate || o.gov || '').trim(),
      phones: phones,
      lat: lat, lng: lng, pos: pos,
      flags: flags,
      _s: ''
    };
    if (lat === null) rec.flags.push('coords');
    rec.phonesN = phones.map(function (p) {
      var np = normPhone(p.n);
      if (!np || !np.href) return null;
      if (np.href.indexOf('tel:') !== 0) np.href = 'tel:' + np.href.replace(/^tel:?/, '');
      np.kind = p.kind || np.kind;
      return np;
    }).filter(Boolean);
    // the sheets' own name for the area is searchable too, while the card and
    // the filter keep the site's area name
    rec.areaAlt = String(o.areaAlt || '').trim();
    rec.svc = Array.isArray(o.svc) ? o.svc : [];
    rec.alt = Array.isArray(o.alt) ? o.alt : [];
    var hay = [rec.name, rec.name_en, rec.area, rec.areaAlt, rec.specialty, TYPE_LABEL[rec.type], rec.address]
      .concat(rec.alt.map(function (t) { return TYPE_LABEL[t] || t; }))
      .concat(rec.alt.reduce(function (a, t) { return a.concat(TYPE_WORDS[t] || []); }, []))
      .concat(TYPE_WORDS[rec.type] || []);
    var net = String(o.networkType || o.network_type || o.network || '').trim().toUpperCase();
    rec.net = (net === 'RN' || net === 'GN' || net === 'EN') ? net : '';
    rec.src = String(o.source || '').trim();
    // the Allianz sheet's own columns: never inferred, only copied
    var pu = String(o.pulse || '').trim();
    rec.pulse = (pu === 'live' || pu === 'not_live') ? pu : 'unknown';
    rec.pkey = String(o.pkey || '').trim();
    rec.extref = String(o.extref || '').trim();
    rec.branch = String(o.branch || '').trim();
    rec.renew = String(o.renew || '').trim();
    rec.brand = String(o.brand || '').trim();
    rec.email = String(o.email || '').trim();
    rec.web = String(o.web || '').trim();
    rec.sheetArea = String(o.sheetArea || '').trim();
    rec.covRN = String(o.covRN || '').trim();
    rec.covGN = String(o.covGN || '').trim();
    rec.chain = o.chain || '';
    rec.er = !!o.er; rec.ip = !!o.ip;
    // a rating only ever comes from the data; never invented here
    rec.rating = (typeof o.rating === 'number' && o.rating > 0) ? o.rating : null;
    rec.ratingCount = (typeof o.ratingCount === 'number') ? o.ratingCount : (typeof o.rating_count === 'number' ? o.rating_count : null);
    rec._s = norm(hay.join(' ')) + ' ' + rec.phonesN.map(function (p) { return p.label; }).join(' ');
    rec._wa = rec._s.split(' ').filter(Boolean);
    rec._w = ' ' + rec._s.split(/[^\w\u0600-\u06FF]+/).filter(Boolean).join(' ') + ' ';
    return rec;
  }

  // rows parked on one identical coordinate (an area centre, a copied sheet
  // point) must not each claim a precise distance: they are one approximate
  // spot, and the list says so
  function markBranches() {
    var groups = {};
    store.list.forEach(function (r) {
      var k = r.name + '|' + (r.area || '');
      (groups[k] || (groups[k] = [])).push(r);
    });
    Object.keys(groups).forEach(function (k) {
      var g = groups[k];
      if (g.length < 2) return;
      for (var i = 0; i < g.length; i++) { g[i].branchN = g.length; }
    });
  }

  function markSharedPoints() {
    var seen = {};
    store.list.forEach(function (r) {
      if (r.lat === null || r.lng === null) return;
      var k = r.lat.toFixed(5) + ',' + r.lng.toFixed(5);
      (seen[k] || (seen[k] = [])).push(r);
    });
    Object.keys(seen).forEach(function (k) {
      var g = seen[k];
      if (g.length < 2) return;
      for (var i = 0; i < g.length; i++) { g[i].sharedN = g.length; }
    });
  }

  function validateCoords() {
    if (!store.areaList.length) return;
    var centres = {};
    store.areaList.forEach(function (a) { if (a.centerLat !== null) centres[a.name] = a; });
    store.list.forEach(function (r) {
      if (r.pos !== 'exact' || r.lat === null) return;
      var a = centres[r.area];
      if (!a) return;
      if (haversine(a.centerLat, a.centerLng, r.lat, r.lng) > 4000) {
        r.lat = a.centerLat; r.lng = a.centerLng; r.pos = 'approx';
      }
    });
  }

  function addRecords(arr) {
    for (var i = 0; i < arr.length; i++) {
      var r = prep(arr[i]);
      if (r) {
        store.list.push(r);
        if (r.net) store.hasNet = true;
        if (r.src && store.srcList.indexOf(r.src) === -1) store.srcList.push(r.src);
        if (r.src) store.hasSrc = true;
      }
    }
    store.loaded = store.list.length;
    markSharedPoints();
    markBranches();
    syncOptionalFilters();
  }

  // the network control only exists when the data carries it
  function syncOptionalFilters() {
    if ($('netWrap')) $('netWrap').hidden = !store.hasNet;
  }

  function medianDistance(list, lat, lng) {
    var ds = list.map(function (r) { return haversine(lat, lng, r.lat, r.lng); }).sort(function (x, y) { return x - y; });
    return ds.length ? Math.round(ds[Math.floor(ds.length / 2)]) : null;
  }

  function buildAreaIndex() {
    var map = {}, out = [];
    store.list.forEach(function (r) { if (r.area) { var q = map[r.area] || (map[r.area] = { name: r.area, n: 0, ex: 0, lat: 0, lng: 0, allLat: 0, allLng: 0, all: 0, gov: r.gov }); q.n++; } });
    store.list.forEach(function (r) {
      if (!r.area || r.lat === null) return;
      var a = map[r.area];
      if (!a) { a = map[r.area] = { name: r.area, n: 0, ex: 0, lat: 0, lng: 0, allLat: 0, allLng: 0, all: 0, gov: r.gov }; }
      a.allLat += r.lat; a.allLng += r.lng; a.all++;
      if (r.pos === 'exact') { a.lat += r.lat; a.lng += r.lng; a.ex++; }
    });
    // where the area actually is: vote the exact coordinates into 500 m cells
    // and centre on the busiest cell. A plain mean is dragged by one wrong or
    // copied coordinate, which used to put a whole district in the wrong place.
    // both building-precise and street-level coordinates are real places: the
    // street ones (838 rows) used to be ignored, which left many areas centred
    // on the handful of exact rows they happened to have
    var pts = {};
    store.list.forEach(function (r) {
      if (!r.area || r.lat === null) return;
      if (r.pos !== 'exact' && r.pos !== 'street') return;
      (pts[r.area] || (pts[r.area] = [])).push(r);
    });
    Object.keys(map).forEach(function (k) {
      var a = map[k];
      a.c = a.ex;
      var list = pts[k] || [];
      if (list.length) {
        var cells = {}, best = null, bestN = 0;
        list.forEach(function (r) {
          var key = Math.round(r.lat / 0.0045) + '|' + Math.round(r.lng / 0.0045);
          var c = cells[key] || (cells[key] = { lat: Math.round(r.lat / 0.0045), lng: Math.round(r.lng / 0.0045), n: 0, rows: [] });
          c.n++; c.rows.push(r);
          if (c.n > bestN) { bestN = c.n; best = c; }
        });
        var near = list.filter(function (r) {
          return Math.abs(r.lat / 0.0045 - best.lat) < 1.6 && Math.abs(r.lng / 0.0045 - best.lng) < 1.6;
        });
        if (!near.length) near = list;
        // the median ignores the one coordinate that is in the wrong district;
        // a mean follows it
        function med(vals) {
          vals.sort(function (x, y) { return x - y; });
          var m = Math.floor(vals.length / 2);
          return vals.length % 2 ? vals[m] : (vals[m - 1] + vals[m]) / 2;
        }
        a.centerLat = med(near.map(function (r) { return r.lat; }));
        a.centerLng = med(near.map(function (r) { return r.lng; }));
        a.coreN = near.length;
        a.coreExact = near.filter(function (r) { return r.pos === 'exact'; }).length;
        a.spread = medianDistance(near, a.centerLat, a.centerLng);
      } else {
        a.centerLat = a.all ? a.allLat / a.all : null;
        a.centerLng = a.all ? a.allLng / a.all : null;
        a.spread = null;
      }
      out.push(a);
    });
    out.sort(function (x, y) { return x.name.localeCompare(y.name, 'ar'); });
    // the directory's own area counts are the truth: rows still arriving must
    // not make an area look smaller than it is
    if (store.manifestAreas) {
      var have = {};
      out.forEach(function (a) {
        have[a.name] = 1;
        if (store.manifestAreas[a.name] !== undefined) a.n = store.manifestAreas[a.name];
        if (store.manifestAreaGov && store.manifestAreaGov[a.name]) a.gov = store.manifestAreaGov[a.name];
      });
      Object.keys(store.manifestAreas).forEach(function (nm) {
        if (have[nm]) return;
        out.push({ name: nm, n: store.manifestAreas[nm], ex: 0, c: 0, all: 0, lat: 0, lng: 0, allLat: 0, allLng: 0,
                   centerLat: null, centerLng: null, gov: (store.manifestAreaGov || {})[nm] || '' });
      });
      out.sort(function (x, y) { return x.name.localeCompare(y.name, 'ar'); });
    }
    store.areaList = out;
    store.byArea = map;
    fillAreaSelects(out);
    fillSpecSelect();
  }

  function fillAreaSelects(areas) {
    if ($('govSel')) {
      var gc = { 'القاهرة': 0, 'الجيزة': 0 };
      // counted from the rows on screen, not from the manifest: the manifest
      // was written before the last dedupe and drifted by 9
      if (store.ready) {
        store.list.forEach(function (r) { if (gc[r.gov] !== undefined) gc[r.gov]++; });
      } else if (store.govCounts) {
        Object.keys(store.govCounts).forEach(function (k) { if (gc[k] !== undefined) gc[k] = store.govCounts[k]; });
      }
      Array.prototype.forEach.call(($('govSel') || {options: []}).options, function (o) {
        if (o.value && gc[o.value] !== undefined) o.textContent = o.value + ' (' + num(gc[o.value]) + ')';
      });
    }
    var list = areas.filter(function (a) { return !state.gov || a.gov === state.gov; });
    var opts = list.map(function (a) {
      return '<option value="' + esc(a.name) + '">' + esc(a.name) + ' (' + num(a.n) + ')</option>';
    }).join('');
    ['areaSel', 'myArea', 'emArea'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      var keep = el.value;
      var head = el.options[0] ? el.options[0].outerHTML : '';
      el.innerHTML = head + opts;
      if (keep) el.value = keep;
    });
    renderAreaChips();
  }

  // the governorate lists its own areas, each with its count: one tap filters
  // the rows to that area, the same numbers the select shows
  function renderAreaChips() {
    var el = $('areaChips');
    if (!el) return;
    if (!state.gov) { el.hidden = true; el.innerHTML = ''; return; }
    var list = (store.areaList || []).filter(function (a) { return a.gov === state.gov && a.n; });
    list.sort(function (x, y) { return y.n - x.n; });
    var html = '<button class="chip" type="button" data-area="" aria-pressed="' + (!state.area) + '">' +
      tr('كل مناطق') + ' ' + esc(tr(state.gov)) + '</button>';
    html += list.map(function (a) {
      return '<button class="chip" type="button" data-area="' + esc(a.name) + '" aria-pressed="' + (state.area === a.name) + '">' +
        esc(tr(a.name)) + ' <span class="n">' + num(a.n) + '</span></button>';
    }).join('');
    el.innerHTML = html;
    el.hidden = false;
  }

  function fillSpecSelect() {
    var counts = {};
    store.list.forEach(function (r) { if (r.specialty) counts[r.specialty] = (counts[r.specialty] || 0) + 1; });
    var list = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
    var el = $('specSel');
    if (!el) return;
    var keep = el.value;
    el.innerHTML = '<option value="">كل التخصصات</option>' + list.map(function (s) {
      return '<option value="' + esc(s) + '">' + esc(s) + ' (' + num(counts[s]) + ')</option>';
    }).join('');
    if (keep) el.value = keep;
  }


  function renderTypeChips() {
    // one compact select instead of a wall of chips: the row above the list
    // carries search, type, area and distance together
    var el = $('typeSel');
    if (!el) return;
    var counts;
    if ((!filtersActive() || !store.ready) && store.counts) {
      counts = { all: store.total || store.loaded };
      Object.keys(store.counts).forEach(function (k) { counts[k] = store.counts[k]; });
    } else {
      counts = typeCounts();
    }
    var html = '<option value="all">كل الأنواع (' + num(counts.all || 0) + ')</option>';
    TYPE_ORDER.forEach(function (t) {
      if (!counts[t]) return;
      html += '<option value="' + t + '">' + esc(TYPE_LABEL[t]) + ' (' + num(counts[t]) + ')</option>';
    });
    el.innerHTML = html;
    el.value = state.type;
  }



  function loadData() {
    fetch('data/manifest.json?dv=' + DATA_V, { cache: 'no-cache' })
      .then(function (r) { return r.json(); })
      .then(function (m) {
        store.total = m.total || 0;
        store.counts = m.counts || null;
        store.manifest = m;
        store.manifestAreas = m.areas || null;
        store.manifestAreaGov = m.areaGov || null;
        store.govCounts = m.govs || null;
        // the manifest carries the whole directory's numbers, so the filters and
        // the header are right before a single shard has arrived
        buildAreaIndex();
        renderTypeChips();
        setTimeout(detectNetworkArea, 0);
        // paint the loading shape and the directory's own total straight away,
        // before the first shard: never "0 نتيجة"
        if (state.view === 'search') renderSearch();
        store.shards = (m.shards || []).length;
        $('heroStat').innerHTML = '<span class="dot" aria-hidden="true"></span><b>' + num(store.total) + '</b> مكان في القاهرة والجيزة';
        var files = m.shards.map(function (s) { return s.file; });
        // one shard first, the rest after the page is idle: the list is usable
        // before the second request is even made.
        fetchShard(files[0]).then(function () {
          if (state.view === 'search') renderSearch();
          // the rest go out together, not one after another: the search has to
          // answer for the whole directory, so nothing waits for an idle moment
          var rest = files.slice(1), i = 0, inflight = 0, MAX = 4;
          function pump() {
            while (inflight < MAX && i < rest.length) {
              inflight++;
              fetchShard(rest[i++]).then(function () { inflight--; pump(); });
            }
          }
          pump();
        });
      })
      .catch(function () {
        $('resCount').textContent = 'مش قادرين نحمّل الدليل دلوقتي.';
        $('loadbar').hidden = true;
      });
  }

  function fetchShard(file, attempt) {
    attempt = attempt || 0;
    var url = 'data/' + file + '?dv=' + DATA_V + (attempt ? '&r=' + attempt : '');
    // ?slow=NNNN delays every shard by NNNN ms so the loading state can be
    // checked on a phone-speed connection; it does nothing without the param
    var slow = parseInt((location.search.match(/[?&]slow=(\d+)/) || [])[1] || '0', 10);
    var gate = slow > 0 ? new Promise(function (res) { setTimeout(res, slow); }) : Promise.resolve();
    return gate.then(function () { return fetch(url, { cache: attempt ? 'no-store' : 'force-cache' }); })
      .then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        return r.json();
      })
      .then(function (arr) {
        if (Array.isArray(arr)) addRecords(arr);
        store.done++;
        try { afterShard(); } catch (e) { window.__qerr = String((e && e.message) || e); }
      })
      .catch(function () {
        // a shard can fail once on a flaky connection; try again before giving up
        if (attempt < 2) {
          return new Promise(function (res) { setTimeout(res, 800 * (attempt + 1)); })
            .then(function () { return fetchShard(file, attempt + 1); });
        }
        store.failed = (store.failed || 0) + 1;
        store.done++;
        afterShard();
        return null;
      });
  }

  var afterShard = debounce(function () {
    setTimeout(applyI18n, 0);
    buildAreaIndex();
    validateCoords();
    markSharedPoints();
    markBranches();
    renderTypeChips();
    if (state.view === 'search') renderSearch();
    if (state.view === 'near' && state.pos) renderNear();
    if (state.view === 'fav') renderFav();
    if (state.view === 'emergency' && state.pos) renderEmergency();
    var pct = store.shards ? Math.round((store.done / store.shards) * 100) : 0;
    var bar = $('loadbar');
    if (store.done < store.shards) {
      bar.hidden = false;
      bar.firstElementChild.style.width = pct + '%';
    } else {
      bar.hidden = true;
      store.ready = true;
      if (!state.areaDetected) { state.areaDetected = 1; detectNetworkArea(); }
    }
    // the hint line belongs to renderSearch: it carries the status breakdown,
    // and the loading progress is prefixed there while the shards arrive
    if (state.view === 'search') renderSearch();
  }, 60);

  // ---------- search ----------
  function expand(tokens) {
    // each query word becomes a group: the word itself plus its synonyms.
    // A record matches the group if any member matches.
    var groups = [];
    tokens.forEach(function (t) {
      if (STOP[t]) return;
      var g = [t].concat(SYN[t] || []).filter(function (v, i, a) { return a.indexOf(v) === i; });
      groups.push(g);
    });
    return groups;
  }
  // «العلاج الطبيعي» must find a place stored as «علاج طبيعي»: try the word with
  // and without its leading «ال», and allow a one-letter slip on longer words
  function forms(t) {
    var f = [t];
    if (t.indexOf('ال') === 0 && t.length > 3) f.push(t.slice(2));
    return f;
  }

  function wordHit(r, t) {
    var fs = forms(t), i;
    for (i = 0; i < fs.length; i++) {
      var w = fs[i];
      if (w.length >= 3 ? r._w.indexOf(' ' + w) > -1 : r._w.indexOf(' ' + w + ' ') > -1) return true;
    }
    return false;
  }

  function looseHit(r, t) {
    if (t.length < 4) return false;
    for (var i = 0; i < r._wa.length; i++) {
      var w = r._wa[i];
      if (Math.abs(w.length - t.length) > 1) continue;
      if (w.indexOf(t) === 0 || t.indexOf(w) === 0) return true;
      if (lev(w, t) <= 1) return true;
    }
    return false;
  }

  function lev(a, b) {
    var m = a.length, n2 = b.length, i, j, prev = [], cur;
    if (!m || !n2) return Math.max(m, n2);
    for (j = 0; j <= n2; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n2; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n2];
  }

  function matches(r, groups) {
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i], hit = false;
      for (var j = 0; j < g.length; j++) {
        var t = g[j];
        if (/^[0-9+]+$/.test(t)) { if (r._s.indexOf(t) > -1) { hit = true; break; } }
        else if (wordHit(r, t)) { hit = true; break; }
      }
      if (!hit) return false;
    }
    return true;
  }

  // rank by how much of the query the place's own name carries, so a hospital
  // in the area beats a random shop that happens to sit there
  function score(r, terms) {
    if (!terms.length) return 0;
    var n = norm(r.name), sp = norm(r.specialty), ar = norm(r.area), s = 0;
    if (n === terms.join(' ')) s += 120;
    if (n.indexOf(terms.join(' ')) > -1) s += 40;
    for (var i = 0; i < terms.length; i++) {
      var t = terms[i];
      if (n.indexOf(t) === 0 || n.indexOf(' ' + t) > -1) s += 30;
      else if (n.indexOf(t) > -1) s += 18;
      if (sp.indexOf(t) > -1) s += 8;
      if (ar.indexOf(t) > -1) s += 8;
      if (r._w.indexOf(' ' + t + ' ') > -1) s += 4;
    }
    return s;
  }

  function applySort(out, terms) {
    var mode = state.sort;
    if (mode === 'near' && state.pos) {
      out.sort(function (a, b) {
        var da = a.lat === null ? Infinity : haversine(state.pos.lat, state.pos.lng, a.lat, a.lng);
        var db = b.lat === null ? Infinity : haversine(state.pos.lat, state.pos.lng, b.lat, b.lng);
        return da - db || a.name.localeCompare(b.name, 'ar');
      });
      return out;
    }
    if (mode === 'az') { out.sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); }); return out; }
    if (mode === 'phones') {
      out.sort(function (a, b) { return (b.phonesN.length - a.phonesN.length) || a.name.localeCompare(b.name, 'ar'); });
      return out;
    }
    if (terms && terms.length) {
      out.sort(function (a, b) { return score(b, terms) - score(a, terms) || a.name.localeCompare(b.name, 'ar'); });
    } else {
      out.sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); });
    }
    return out;
  }

  var SORTS = [['relevance', 'الأنسب'], ['near', 'الأقرب'], ['az', 'أبجدي'], ['phones', 'الأكثر أرقام']];

  function renderSortChips() {
    var el = $('sortChips');
    if (!el) return;
    var html = '';
    SORTS.forEach(function (x) {
      html += '<button class="chip" type="button" data-sort="' + x[0] + '" aria-pressed="' + (state.sort === x[0]) + '">' + x[1] + '</button>';
    });
    el.innerHTML = html;
  }

  // the same bar in the nearest tab. «الأنسب» is left out there because it
  // ranks against a search query and that tab has none, so the chip would do
  // nothing; the rest are identical.
  function renderNearDistChips() {
    var el = $('nearDistChips');
    if (!el) return;
    var opts = [[0, 'كل المسافات'], [1, 'أقل من ١ كم'], [3, 'أقل من ٣ كم'], [5, 'أقل من ٥ كم'], [10, 'أقل من ١٠ كم']];
    el.innerHTML = opts.map(function (o) {
      return '<button class="chip" data-ndist="' + o[0] + '" aria-pressed="' + (String(state.nearDist) === String(o[0])) + '">' + o[1] + '</button>';
    }).join('');
  }

  function renderNearSortChips() {
    var el = $('nearSortChips');
    if (!el) return;
    var html = '';
    SORTS.forEach(function (x) {
      if (x[0] === 'relevance') return;
      html += '<button class="chip" type="button" data-nsort="' + x[0] + '" aria-pressed="' + (state.nearSortMode === x[0]) + '">' + x[1] + '</button>';
    });
    el.innerHTML = html;
  }

  function renderFav() {
    var el = $('favResults');
    if (!el) return;
    var rows = store.list.filter(isFav);
    rows.sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); });
    el.innerHTML = rows.length ? rows.map(cardHTML).join('')
      : '<div class="empty"><b>لسه محفظتش حاجة</b>دوس على القلب في أي كارت، وهتلاقيه هنا في أي وقت.</div>';
    if ($('favCount')) $('favCount').innerHTML = '<b>' + num(rows.length) + '</b> مكان محفوظ على جهازك';
  }

  function queryTerms() {
    // in auto mode the symptom words are not used as a name filter: the type
    // they point at is what the user meant
    var raw = (state.q && !state.ignoreText) ? norm(state.q).split(' ').filter(Boolean) : [];
    var tokens = expand(raw);
    var terms = raw.filter(function (t) { return !STOP[t]; });
    if (!terms.length) terms = raw;
    return { tokens: tokens, terms: terms };
  }

  // the filters that are not the type chip itself: the chip numbers are counted
  // over exactly this set, so a chip number and the results it opens are the
  // same number on the same screen
  function filtersActive() {
    return !!(state.q || state.gov || state.area || state.spec || state.net || state.src);
  }

  function typeCounts() {
    var q = queryTerms(), c = { all: 0 };
    for (var i = 0; i < store.list.length; i++) {
      var r = store.list[i];
      if (state.gov && r.gov !== state.gov) continue;
      if (state.area && r.area !== state.area) continue;
      if (state.spec && r.specialty !== state.spec) continue;
      if (state.net && r.net !== state.net) continue;
      if (state.src && r.src !== state.src) continue;
      if (q.tokens.length && !matches(r, q.tokens)) continue;
      c.all++;
      c[r.type] = (c[r.type] || 0) + 1;
    }
    return c;
  }

  function filtered() {
    var qq = queryTerms(), tokens = qq.tokens, terms = qq.terms;
    var out = [], far = [];
    state.radiusNote = false;
    for (var i = 0; i < store.list.length; i++) {
      var r = store.list[i];
      if (state.type !== 'all' && r.type !== state.type && !(r.alt && r.alt.indexOf(state.type) > -1)) continue;
      if (state.gov && r.gov !== state.gov) continue;
      if (state.area && r.area !== state.area) continue;
      if (state.spec && r.specialty !== state.spec) continue;
      if (state.net && r.net !== state.net) continue;
      if (state.src && r.src !== state.src) continue;
      if (state.pulse === 'live' && r.pulse !== 'live') continue;
      if (tokens.length && !matches(r, tokens)) continue;
      if (state.radius && state.pos && r.lat !== null &&
          haversine(state.pos.lat, state.pos.lng, r.lat, r.lng) > state.radius) { far.push(r); continue; }
      out.push(r);
    }
    if (state.radius && !out.length && far.length) {
      // nothing inside the radius: show the nearest of the area rather than an
      // empty screen, and say the distances are approximate
      far.sort(function (a, b) {
        var da = a.lat === null ? Infinity : haversine(state.pos.lat, state.pos.lng, a.lat, a.lng);
        var db = b.lat === null ? Infinity : haversine(state.pos.lat, state.pos.lng, b.lat, b.lng);
        return da - db;
      });
      out = far;
      state.radiusNote = true;
    }
    applySort(out, terms);
    return out;
  }

  // one tap from a distance to the place on the map: real coordinates when we
  // have them, otherwise a name+address search so it never lands on a wrong pin
  function mapsHref(r) {
    var base = 'https://www.google.com/maps/search/?api=1&query=';
    if (r.pos === 'exact' && r.lat !== null && r.lng !== null) {
      return base + r.lat + ',' + r.lng;
    }
    var q = [r.name, r.address, r.area, r.gov].filter(Boolean).join(' ');
    return base + encodeURIComponent(q);
  }

  var PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.2A7 7 0 0 0 5 9.8C5 14.8 12 21 12 21Z"/><circle cx="12" cy="9.6" r="2.6"/></svg>';

  function distChip(r, d, forceApprox) {
    var approx = r.pos === 'approx' || !!forceApprox;
    var label, cls = 'dist maps';
    if (r.pos === 'none') {
      // no coordinate in the source: say so, never print a made-up distance
      return '<span class="distfb">العنوان مش متاح على الخريطة</span>';
    }
    if (r.pos === 'street') {
      // a street-name match is not a building: no metre-precise number here
      label = 'على الشارع'; cls += ' approx street';
    } else if (r.sharedN > 1 && !approx) {
      // several places on the same coordinate: a quiet line, no chip and no
      // metre-precise number
      return '<span class="distnote">' + tr('أماكن في نفس المنطقة التقريبية') + '</span>';
    } else if (r.sharedN > 1 && approx) {
      return '<span class="distnote">' + tr('≈ أماكن في نفس المنطقة التقريبية') + '</span>';
    } else if (d !== null) {
      label = (approx ? '≈ ' : '') + km(d) + (approx ? ' · تقريبي' : '');
      if (approx) cls += ' approx';
    } else if (approx) {
      label = '≈ موقع تقريبي'; cls += ' approx';
    } else if (r.pos === 'none') {
      return '<span class="distfb">العنوان مش متاح على الخريطة</span>';
    } else {
      return '';
    }
    return '<a class="' + cls + '" href="' + mapsHref(r) + '" target="_blank" rel="noopener noreferrer"' +
      ' aria-label="افتح المكان على الخرايط" title="افتح على الخرايط">' + PIN + '<span>' + label + '</span></a>';
  }

  function distanceFor(r) {
    if (!state.pos || r.lat === null) return null;
    return haversine(state.pos.lat, state.pos.lng, r.lat, r.lng);
  }

  // ---------- favourites ----------
  function favKey(r) { return r.name + '|' + r.area; }
  function loadFav() {
    try {
      var a = JSON.parse(localStorage.getItem('qareeb-fav') || '[]');
      if (Array.isArray(a)) a.forEach(function (k) { state.fav[k] = 1; });
    } catch (e) {}
  }
  function saveFav() {
    try { localStorage.setItem('qareeb-fav', JSON.stringify(Object.keys(state.fav))); } catch (e) {}
  }
  function isFav(r) { return !!state.fav[favKey(r)]; }
  function findByKey(k) {
    for (var i = 0; i < store.list.length; i++) if (favKey(store.list[i]) === k) return store.list[i];
    return null;
  }
  function toggleFav(r) {
    var k = favKey(r);
    if (state.fav[k]) delete state.fav[k]; else state.fav[k] = 1;
    saveFav();
    var b = document.querySelectorAll('.favbtn[data-k="' + esc(k) + '"]');
    for (var i = 0; i < b.length; i++) b[i].setAttribute('aria-pressed', String(!!state.fav[k]));
    if (state.view === 'fav') renderFav();
    return !!state.fav[k];
  }

  // ---------- share ----------
  function shareRecord(r) {
    var url = mapsHref(r);
    var where = [r.address, r.area, r.gov].filter(Boolean).join('، ');
    var text = r.name + (where ? ' — ' + where : '') + '\n' + url;
    if (navigator.share) {
      // the url is already the last line of `text`; passing it again as `url`
      // made phones print the link twice in the message
      navigator.share({ title: r.name, text: text }).catch(function () {
        window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
      });
      return;
    }
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
  }

  var HEART = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.4S4.4 15.2 4.4 10a4.1 4.1 0 0 1 7.6-2.1A4.1 4.1 0 0 1 19.6 10c0 5.2-7.6 10.4-7.6 10.4Z"/></svg>';
  var SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.2 10.8 15.8 6.7M8.2 13.2l7.6 4.1"/></svg>';

  function shareText(r) {
    var where = [r.address, r.area, r.gov].filter(Boolean).join('، ');
    return r.name + (where ? ' — ' + where : '') + '\n' + mapsHref(r);
  }

  function cardActions(r) {
    // the share control is a real link, so it still works where the share
    // sheet isn't available; the sheet takes over when it is
    return '<button class="ico favbtn" type="button" data-k="' + esc(favKey(r)) + '" aria-pressed="' + isFav(r) + '" aria-label="حفظ في مفضلتي" title="حفظ في مفضلتي">' + HEART + '</button>' +
      '<a class="ico sharebtn" href="https://wa.me/?text=' + encodeURIComponent(shareText(r)) + '" target="_blank" rel="noopener noreferrer" data-k="' + esc(favKey(r)) + '" aria-label="مشاركة على واتساب" title="مشاركة">' + SHARE + '</a>';
  }

  function ratingHTML(r) {
    if (r.rating) {
      return '<div class="rate"><b>★ ' + r.rating.toFixed(1) + '</b>' +
        (r.ratingCount ? ' <span>(' + num(r.ratingCount) + ')</span>' : '') + '</div>';
    }
    return '<a class="ratebtn" href="' + mapsHref(r) + '" target="_blank" rel="noopener noreferrer">شوف التقييم على الخرائط</a>';
  }


  function cardHTML(r, opt) {
    opt = opt || {};
    var d = opt.d !== undefined ? opt.d : distanceFor(r);
    var phone = firstDialable(r.phonesN);
    var distHTML = distChip(r, d, opt.approxAll);
    // the address gets its own line under the area. inside the foot row a long
    // address ran underneath the call button and pushed the button out of the
    // card, so the row holds only the distance chip and the button now.
    var addrHTML = '';
    if (r.address && (r.branchN > 1 || !distHTML)) {
      addrHTML = '<div class="addr">' + esc(r.address) + '</div>';
    } else if (!distHTML) {
      addrHTML = '<div class="addr none">' + tr('العنوان مش متاح') + '</div>';
    }
    var callHTML = phone
      ? '<button class="callbtn' + (opt.em ? ' em' : '') + '" type="button" data-open="' + esc(r.id) + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.6 3.5h3l1.5 4-2 1.4a11.5 11.5 0 0 0 5.5 5.5l1.4-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z"/></svg>' + tr(phone.kind === 'hotline' ? 'خط ساخن' : 'اتصال') + '</button>'
      : '<span class="callbtn ghost' + (opt.em ? ' em' : '') + '">الرقم مش متاح</span>';
    // the card stays quiet: name, type, area, distance, call. Everything else
    // is one tap away in the place sheet.
    return '<article class="card ct-' + r.type + '" data-id="' + esc(r.id) + '" tabindex="0" role="button" aria-label="' + esc(r.name) + ' — تفاصيل المكان">' +
      '<div class="top"><h3>' + esc(r.name) + '</h3>' +
        '<button class="favbtn ico" type="button" data-k="' + esc(favKey(r)) + '" aria-pressed="' + isFav(r) + '" aria-label="' + tr('مفضلة') + '" title="' + tr('مفضلة') + '">' + HEART + '</button></div>' +
      '<div class="meta"><span class="badge t-' + r.type + '">' + TYPE_LABEL[r.type] + '</span><span class="arealn">' + esc(r.area || '') + '</span></div>' +
      addrHTML +
      '<div class="foot">' + (distHTML || '') + '<span class="spacer"></span>' + callHTML + '</div>' +
      '</article>';
  }

  // what people actually type: a symptom, not a specialty. Each row maps a
  // group of words (Egyptian + MSA) to the type of place that treats it.
  var SYMPTOMS = [
    { type: 'dental', words: ['ضرس', 'ضرسي', 'سنان', 'سني', 'اسنان', 'أسنان', 'لثة', 'لثه', 'تسوس', 'حشو', 'خلع', 'تقويم', 'ضرس العقل', 'وجع سن'] },
    { type: 'optics', words: ['نظارة', 'نظاره', 'نظارات', 'نظري', 'نظر', 'عين', 'عيني', 'عيون', 'رؤية', 'رؤيه', 'عدسات', 'نظارة طبية'] },
    { type: 'physio', words: ['ظهري', 'ظهر', 'ضهري', 'رقبتي', 'رقبه', 'رقبة', 'غضروف', 'خشونة', 'خشونه', 'تأهيل', 'تاهيل', 'علاج طبيعي', 'كتفي', 'كتف', 'ركبتي', 'ركبة', 'ركبه', 'شد عضلي', 'اصابة رياضية'] },
    { type: 'imaging', words: ['اشعة', 'أشعة', 'رنين', 'مقطعية', 'مقطعيه', 'سونار', 'ايكو', 'إيكو', 'موجات صوتية', 'دوبلر', 'اشعه'] },
    { type: 'lab', words: ['تحليل', 'تحاليل', 'تحليل دم', 'بول', 'وظائف كلى', 'وظائف كبد', 'مزرعة', 'هرمونات', 'سكر صايم', 'صورة دم'] },
    { type: 'hospital', words: ['كسر', 'حادثة', 'حادث', 'اسعاف', 'إسعاف', 'طوارئ', 'جرح', 'نزيف', 'ولادة', 'ولاده', 'عملية', 'عمليات', 'بطن حاد'] },
    { type: 'pharmacy', words: ['دوا', 'دواء', 'روشتة', 'روشته', 'وصفة', 'وصفه', 'صيدلية', 'صيدليه'] },
    { type: 'clinic', words: ['صداع', 'حرارة', 'حراره', 'سخونية', 'سخونيه', 'برد', 'كحة', 'كحه', 'زور', 'التهاب', 'دوخة', 'دوخه', 'دوار', 'مغص', 'اسهال', 'إسهال', 'ترجيع', 'قيء', 'حساسية', 'حساسيه', 'هرش', 'طفح', 'سكر', 'ضغط', 'باطنة', 'باطنه', 'اطفال', 'أطفال', 'زورتي'] }
  ];

  function detectSymptom(q) {
    var t = ' ' + norm(q || '') + ' ';
    if (!t.trim()) return null;
    var i, j, row, w;
    for (i = 0; i < SYMPTOMS.length; i++) {
      row = SYMPTOMS[i];
      for (j = 0; j < row.words.length; j++) {
        if (t.indexOf(' ' + norm(row.words[j]) + ' ') > -1) return { type: row.type, word: row.words[j] };
      }
    }
    // a word glued to a prefix/suffix still counts (ضرسي بيوجعني)
    for (i = 0; i < SYMPTOMS.length; i++) {
      row = SYMPTOMS[i];
      for (j = 0; j < row.words.length; j++) {
        w = norm(row.words[j]);
        if (w.length >= 3 && t.indexOf(w) > -1) return { type: row.type, word: row.words[j] };
      }
    }
    return null;
  }

  function renderSuggest(sym) {
    var el = $('suggest');
    if (!el) return;
    if (!sym) {
      el.hidden = true;
      $('suggestBtn').textContent = '';
      $('suggestBtn').removeAttribute('data-type');
      $('suggestBtn').hidden = false;
      return;
    }
    if (state.autoType) {
      // already showing that type: say so instead of asking again
      el.hidden = false;
      $('suggestBtn').textContent = '';
      $('suggestBtn').removeAttribute('data-type');
      $('suggestBtn').hidden = true;
      $('suggestLbl').textContent = 'عرضتلك ' + TYPE_LABEL[state.autoType] + ' لأنك كتبت «' + sym.word + '»';
      return;
    }
    $('suggestLbl').textContent = tr('شكلك تقصد:');
    $('suggestBtn').hidden = false;
    $('suggestBtn').textContent = TYPE_LABEL[sym.type];
    $('suggestBtn').setAttribute('data-type', sym.type);
    el.hidden = false;
  }

  function renderSearch() {
    var sym = state.q ? detectSymptom(state.q) : null;
    var auto = false;
    if (sym) {
      // nothing matched the typed words by name: show what the words mean,
      // unless the user has picked a different type himself
      state.ignoreText = false;
      if (!filtered().length && (!state.autoType || state.type === state.autoType)) auto = true;
    }
    if (auto) {
      state.autoType = sym.type;
      state.type = sym.type;
      state.ignoreText = true;
    } else if (!sym) {
      if (state.autoType) state.type = 'all';   // text cleared: back to normal
      state.autoType = null;
      state.ignoreText = false;
    } else {
      state.autoType = null;
      state.ignoreText = false;
    }
    renderTypeChips();
    renderSuggest(sym);
    var list = filtered();
    if (!list.length && state.q && !state.ignoreText) {
      var g2 = expand(norm(state.q).split(' ').filter(Boolean));
      list = store.list.filter(function (r) {
        return g2.every(function (grp) {
          return grp.some(function (t) { return wordHit(r, t) || looseHit(r, t); });
        });
      });
      if (list.length) list = list.slice().sort(function (a, b) { return score(b, g2) - score(a, g2); });
    }
    var loading = !store.ready && !store.failed;
    if (loading && (state.q || filtersActive())) {
      // searching half a directory answers with half the directory: hold the
      // list until every shard is in, and say so plainly
      $('results').innerHTML = '<div class="skel" aria-hidden="true"><div class="skcard"></div><div class="skcard"></div><div class="skcard"></div></div>' +
        '<p class="sknote">بنجهّز البحث… ' + num(store.loaded) + ' من ' + num(store.total) + '</p>';
      if ($('resHint')) $('resHint').textContent = tr('البحث بيدوّر في الدليل كله ({n} مكان)، مش في الجزء اللي نزل بس.').replace('{n}', num(store.total));
      if ($('resCount')) $('resCount').innerHTML = '<b>' + num(store.total) + '</b> مكان · بنجهّز البحث';
      $('moreBtn').hidden = true;
      $('clearQ').hidden = !state.q;
      renderFlagged();
      return;
    }
    var slice = list.slice(0, state.limit);
    var html = slice.map(cardHTML).join('');
    if (!html) {
      if (loading) {
        // the data is still arriving: show the shape of the list, never "no results"
        html = '<div class="skel" aria-hidden="true"><div class="skcard"></div><div class="skcard"></div><div class="skcard"></div></div>' +
          '<p class="sknote">' + tr('بيتحمّل… {a} من {b}').replace('{a}', num(store.loaded)).replace('{b}', num(store.total)) + '</p>';
      } else if (store.failed && !store.loaded) {
        html = '<div class="empty"><b>' + tr('التحميل مش مكتمل') + '</b>' + tr('النت ضعيف أو السيرفر مش رادّ.') +
          '<button class="retrybtn" type="button" onclick="location.reload()">' + tr('جرّب تاني') + '</button></div>';
      } else {
        html = '<div class="empty"><b>' + tr('مش لاقيين نتائج') + '</b>' + tr('جرّب اسم تاني، أو غيّر النوع أو المنطقة.') + '</div>';
      }
    }
    $('results').innerHTML = html;
    var hint = '';
    if (state.type !== 'all') {
      var viaAlt = list.filter(function (r) { return r.type !== state.type && r.alt && r.alt.indexOf(state.type) > -1; }).length;
      if (viaAlt) hint = tr('منهم {n} مراكز أشعة وتحاليل، بتظهر كمان تحت «تحاليل»').replace('{n}', num(viaAlt));
    }
    if (state.radiusNote && state.pos) {
      hint = tr('مفيش نتايج في حدود {r} كم — دي أقرب النتايج في {a}، والمسافات تقريبية على مستوى المنطقة.')
        .replace('{r}', String(Math.round(state.radius / 1000)))
        .replace('{a}', tr(state.pos.area || 'المنطقة'));
    } else if (!store.ready && !store.failed) {
      hint = tr('بنكمّل تحميل الدليل… {a} من {b}').replace('{a}', num(store.loaded)).replace('{b}', num(store.total)) + (hint ? ' · ' + hint : '');
    } else if (window.__qerr) {
      hint = 'ERR: ' + window.__qerr;
    } else if (store.failed) {
      hint = tr('التحميل اتقطع — {a} من {b}. افتح الصفحة تاني.').replace('{a}', num(store.loaded)).replace('{b}', num(store.total));
    }
    if ($('resHint')) $('resHint').textContent = hint;
    if (!store.ready && store.total) {
      // the header number is the directory's own total until every shard is in
      $('resCount').innerHTML = '<b>' + num(store.total) + '</b> ' + tr('مكان') +
        ' · ' + tr(store.failed ? 'التحميل اتقطع' : 'بنكمّل التحميل');
    } else {
      var grand = store.total || list.length;
      $('resCount').innerHTML = list.length === grand
        ? '<b>' + num(list.length) + '</b> ' + tr('نتيجة')
        : tr('{n} نتيجة من {m}').replace('{n}', '<b>' + num(list.length) + '</b>').replace('{m}', num(grand));
    }
    $('moreBtn').hidden = list.length <= state.limit;
    $('clearQ').hidden = !state.q;
    renderFlagged();
  }

  // a row we could not place cleanly is shown here rather than dropped: the
  // count on screen must be the count of the directory, always
  function renderFlagged() {
    var el = $('flagged');
    if (!el) return;
    var rows = store.list.filter(function (r) { return r.flags && r.flags.length; });
    if (!rows.length) { el.innerHTML = ''; el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = '<h2 class="flagged-h">بيانات ناقصة — بنعرضها برضه <span class="cnt">' + num(rows.length) + '</span></h2>' +
      '<p class="flagged-note">الصفوف دي نوعها أو محافظتها أو إحداثياتها مش مكتملة في الدليل، فبنعرضها زي ما هي بدل ما تختفي.</p>' +
      rows.slice(0, 60).map(cardHTML).join('');
  }

  // ---------- where the visitor is, before any permission ----------
  // Cloudflare gives the request's city-level point for free (/api/geo). It is
  // never a street address, so it is used to offer the three nearest areas and
  // the visitor confirms with one tap. The choice is remembered, so «الأقرب
  // ليا» works from then on without any permission prompt.
  var AREA_KEY = 'qareeb-area';

  function savedArea() {
    try { return localStorage.getItem(AREA_KEY) || ''; } catch (e) { return ''; }
  }

  function areaCentre(name) {
    var list = store.areaList || [];
    for (var i = 0; i < list.length; i++) if (list[i].name === name && list[i].centerLat !== null) return list[i];
    return null;
  }

  function nearestAreas(lat, lng, n) {
    return (store.areaList || [])
      .filter(function (a) { return a.centerLat !== null; })
      .map(function (a) { return { a: a, d: haversine(lat, lng, a.centerLat, a.centerLng) }; })
      .sort(function (x, y) { return x.d - y.d; })
      .slice(0, n || 3);
  }

  function hideAreaGuess() {
    if ($('areaGuess')) { $('areaGuess').hidden = true; $('areaGuess').innerHTML = ''; }
  }

  function showAreaGuess(list) {
    var el = $('areaGuess');
    if (!el || !list || !list.length) return;
    el.innerHTML = '<span>' + tr('إحنا شايفين إنك قريب من') + '</span>' +
      list.map(function (x) {
        return '<button class="agbtn" type="button" data-area="' + esc(x.a.name) + '">' + esc(tr(x.a.name)) + '</button>';
      }).join('') +
      '<button class="agbtn ghost" type="button" id="agChange">' + tr('منطقة تانية') + '</button>';
    el.hidden = false;
  }

  function useArea(name, quiet) {
    var a = areaCentre(name);
    if (!a) return false;
    try { localStorage.setItem(AREA_KEY, name); } catch (e) {}
    setPos(a.centerLat, a.centerLng, 'مركز منطقة ' + name + ' (تقريبي)', true);
    state.pos.area = name;
    hideAreaGuess();
    if (state.view === 'near') renderNear();
    if (state.view === 'emergency') renderEmergency();
    if (!quiet && state.view === 'search') {
      var el = $('areaGuess');
      if (el) {
        el.innerHTML = '<span>' + tr('بنعرض لك أقرب الأماكن في') + ' <b>' + esc(tr(name)) + '</b></span>' +
          '<button class="agbtn ghost" type="button" id="agChange">' + tr('غيّر المنطقة') + '</button>';
        el.hidden = false;
      }
    }
    return true;
  }

  function detectNetworkArea() {
    if (!window.fetch) return;
    var saved = savedArea();
    if (saved && areaCentre(saved)) { state.areaChoice = saved; return; }
    fetch('/api/geo', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (g) {
        if (!g || g.lat === null || g.lng === null) return;
        if (!store.areaList || !store.areaList.length) return;
        // a visitor outside Egypt (or a VPN far away) must not be told they are
        // in a Cairo neighbourhood
        if (g.country && g.country !== 'EG') return;
        var near = nearestAreas(g.lat, g.lng, 3);
        if (!near.length) return;
        if (near[0].d > 40000) return;
        state.ipPoint = { lat: g.lat, lng: g.lng, city: g.city || '' };
        if (near[0].d < 3000) {
          // close enough to call it: pick it and say so
          useArea(near[0].a.name, false);
        } else {
          showAreaGuess(near);
        }
      })
      .catch(function () { /* no guess is fine: the button still works */ });
  }

  // ---------- nearest ----------
  function setPos(lat, lng, label, approx) {
    state.pos = { lat: lat, lng: lng, label: label, approx: !!approx };
    showTemp();
    $('posText').textContent = label;
    $('locateBox').hidden = true;
    $('nearBody').hidden = false;
    renderNear();
  }

  // a fix that is kilometres wide is not "my location": it would rank places in
  // a different district and look wrong. Anything above this is treated as no fix.
  var ACC_LIMIT = 400;

  function locate(cb) {
    if (!navigator.geolocation) { cb(new Error('unsupported')); return; }
    navigator.geolocation.getCurrentPosition(function (p) {
      cb(null, p.coords.latitude, p.coords.longitude, p.coords.accuracy || 0);
    }, function (e) { cb(e); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 });
  }

  function locateMessage(kind, acc) {
    var box = $('locateBox');
    if (!box) return;
    var h = box.querySelector('h2'), p = box.querySelector('p');
    if (kind === 'denied') {
      if (h) h.textContent = tr('إذن الموقع مقفول');
      if (p) p.textContent = tr('الإذن مقفول من إعدادات الجهاز، والزرار لوحده مش هيعرف يفتحه. على iPhone: Settings ← Privacy & Security ← Location Services ← Safari Websites ← Allow. وعلى أندرويد: إعدادات المتصفح ← أذونات الموقع ← اسمح. أو اختار منطقتك تحت، والترتيب هيتحسب من مركزها والمسافات هتبان «≈».');
    } else if (kind === 'coarse') {
      if (h) h.textContent = tr('مكانك مش دقيق كفاية');
      if (p) p.textContent = tr('المتصفح رجّع مكان تقريبي بعرض ') + km(acc) + tr('، ومش هنرتّب على أساسه. اختار منطقتك تحت، أو جرّب تاني وخلّي الـGPS شغال.');
    } else if (kind === 'asking') {
      if (h) h.textContent = tr('بنجيب مكانك…');
      if (p) p.textContent = tr('وافق على إذن الموقع اللي هيظهر من المتصفح.');
    } else {
      if (h) h.textContent = tr('حدّد مكانك');
      if (p) p.textContent = tr('اضغط الزرار ووافق على إذن الموقع، ونرتّب لك الأقرب الأول. ولو مش عايز، اختار منطقتك تحت.');
    }
  }

  // ask, and never let a refused permission turn the button into a dead end
  function geoPermission(cb) {
    if (!navigator.permissions || !navigator.permissions.query) { cb(null); return; }
    try {
      navigator.permissions.query({ name: 'geolocation' }).then(function (st) {
        cb(st && st.state);
        st.onchange = function () { cb(st.state); };
      }).catch(function () { cb(null); });
    } catch (e) { cb(null); }
  }

  function askGeo(force) {
    if ($('locateBox')) $('locateBox').hidden = false;
    if ($('nearBody')) $('nearBody').hidden = true;
    if (!navigator.geolocation) { locateMessage('denied'); return; }
    geoPermission(function (st) {
      if (st === 'denied') {
        locateMessage('denied');
        if ($('manualPick')) $('manualPick').classList.remove('hidden');
        return;
      }
      if (st === 'prompt' && !force) {
        locateMessage('ask');
        if ($('manualPick')) $('manualPick').classList.remove('hidden');
        return;
      }
      locateMessage('asking');
      locate(function (err, lat, lng, acc) {
        if (err) {
          locateMessage('denied');
          if ($('manualPick')) $('manualPick').classList.remove('hidden');
          return;
        }
        if (acc && acc > ACC_LIMIT) {
          locateMessage('coarse', acc);
          if ($('manualPick')) $('manualPick').classList.remove('hidden');
          return;
        }
        setPos(lat, lng, 'مكانك الحالي', false);
        if (state.view === 'near') renderNear();
        if (state.view === 'emergency') renderEmergency();
      });
    });
  }

  function sortByDistance() {
    var out = store.list.filter(function (r) {
      if (state.nearType !== 'all' && r.type !== state.nearType) return false;
      return true;
    })
      .map(function (r) {
        // a row with no coordinate is still in the directory: it goes after
        // every placed row rather than disappearing from the list
        return { r: r, d: r.lat === null ? Infinity : haversine(state.pos.lat, state.pos.lng, r.lat, r.lng) };
      })
      .filter(function (x) { return !state.nearDist || x.d <= state.nearDist; });
    out.sort(function (a, b) {
      if (Math.abs(a.d - b.d) < 1) return a.r.name.localeCompare(b.r.name, 'ar');
      return a.d - b.d;
    });
    return out;
  }

  function renderNearTop(all) {
    var el = $('nearTop');
    if (!el) return;
    var top = (all || sortByDistance()).slice().sort(function (a, b) {
      if (Math.abs(a.d - b.d) > 200) return a.d - b.d;
      return (posRank(a.r) - posRank(b.r)) || (a.d - b.d);
    }).slice(0, 3);
    if (!top.length) { el.innerHTML = ''; el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = '<div class="nearTop-h">' + (state.pos && state.pos.approx ? 'أقرب 3 لمركز المنطقة' : 'أقرب 3 ليك') + '</div><div class="nearTop-row">' +
      top.map(function (x) {
        var r = x.r, approx = r.pos === 'approx' || (state.pos && state.pos.approx);
        var ph = firstDialable(r.phonesN);
        return '<article class="mini">' +
          '<div class="mini-name">' + esc(r.name) + '</div>' +
          '<div class="mini-type">' + TYPE_LABEL[r.type] + '</div>' +
          '<div class="mini-dist' + (approx ? ' approx' : '') + '">' +
            (r.pos === 'street' ? 'على الشارع' : ((approx ? '≈ ' : '') + km(x.d) + (approx ? ' تقريبي' : ''))) + '</div>' +
          (ph ? '<a class="mini-call" href="' + ph.href + '" aria-label="اتصل">اتصال</a>' : '<span class="mini-call ghost">الرقم مش متاح</span>') +
          '</article>';
      }).join('') + '</div>';
  }

  function renderNearChips() {
    renderNearChips();
  }

  function renderNear() {
    if (!state.pos) return;
    var all = sortByDistance();
    if (state.nearSortMode === 'az') {
      all.sort(function (a, b) { return a.r.name.localeCompare(b.r.name, 'ar'); });
    } else if (state.nearSortMode === 'phones') {
      all.sort(function (a, b) { return (b.r.phonesN.length - a.r.phonesN.length) || (a.d - b.d); });
    }
    var shown = all.slice(0, state.nearShown || NEAR_CHUNK);   // grows as you scroll
    var areaNote = (state.pos && state.pos.approx && state.pos.area)
      ? '<div class="areamode">' + tr('الترتيب من مركز منطقة {a} — كل المسافات تقريبية. فعّل إذن الموقع عشان نرتّب من مكانك بالظبط.').replace('{a}', '<b>' + esc(state.pos.area) + '</b>') + '</div>'
      : '';
    var html = areaNote + '<div class="groupnote">مرتب بالمسافة. العلامة ≈ معناها إن المسافة تقريبية (مركز منطقة أو إحداثيات على مستوى الحي).</div>';
    html += shown.map(function (x) { return cardHTML(x.r, { d: x.d, approxAll: state.pos && state.pos.approx }); }).join('');

    $('nearCount').innerHTML = state.pos && state.pos.approx
      ? tr('{n} مكان — مرتب من مركز {a} (تقريبي)').replace('{n}', '<b>' + num(all.length) + '</b>').replace('{a}', tr(state.pos.area || 'المنطقة'))
      : '<b>' + num(all.length) + '</b> ' + tr('مكان مرتب بالأقرب من مكانك');
    $('nearMore').hidden = true;   // the rest arrives by itself as you scroll
    var rest = all.length - shown.length;
    if (rest > 0) {
      $('nearResults').innerHTML = html + '<div class="nearSentinel" id="nearSentinel" aria-hidden="true">بنكمّل التحميل…</div>';
      var sent = $('nearSentinel');
      if (sent && 'IntersectionObserver' in window) {
        if (window.__nearObs) window.__nearObs.disconnect();
        window.__nearObs = new IntersectionObserver(function (ents) {
          if (ents.some(function (e) { return e.isIntersecting; })) {
            window.__nearObs.disconnect();
            state.nearShown = (state.nearShown || NEAR_CHUNK) + NEAR_CHUNK;
            renderNear();
          }
        }, { rootMargin: '600px' });
        window.__nearObs.observe(sent);
      }
    } else {
      $('nearResults').innerHTML = html;
    }
    var counts = { all: store.list.length };
    store.list.forEach(function (r) { counts[r.type] = (counts[r.type] || 0) + 1; });
    var nc = { all: 0 };
    store.list.forEach(function (r) { nc.all++; nc[r.type] = (nc[r.type] || 0) + 1; });
    var chipsKey = TYPE_ORDER.map(function (t) { return nc[t] || 0; }).join(',') + '|' + nc.all;
    if ($('nearChips').getAttribute('data-key') !== chipsKey) {
      $('nearChips').setAttribute('data-key', chipsKey);
      var ch = '<button class="chip" data-ntype="all" aria-pressed="true"><span class="lbl">الكل</span> <span class="n">' + num(nc.all) + '</span></button>';
      TYPE_ORDER.forEach(function (t) {
        var full = TYPE_LABEL[t], short = TYPE_LABEL_SHORT[t] || full;
        if (!(nc[t] > 0)) return;   // nothing in the directory, no chip
        ch += '<button class="chip" data-ntype="' + t + '" aria-pressed="false"><span class="lbl">' + full + '</span><span class="lbl-s">' + short + '</span> <span class="n">' + num(nc[t] || 0) + '</span></button>';
      });
      $('nearChips').innerHTML = ch;
    }
    $('nearChips').querySelectorAll('.chip').forEach(function (c) {
      c.setAttribute('aria-pressed', String(c.getAttribute('data-ntype') === state.nearType));
    });
    renderNearDistChips();
    renderNearSortChips();
  }

  // ---------- emergency ----------
  var BAD_NAME = ['مركز', 'عياد', 'معمل', 'معام', 'مختبر', 'لاب'];
  function NOT_HOSPITAL(name) {
    var n = ' ' + norm(name) + ' ';
    for (var i = 0; i < BAD_NAME.length; i++) if (n.indexOf(' ' + BAD_NAME[i]) > -1) return true;
    return false;
  }

  // a building coordinate first, then a street match, then an area centre
  function posRank(r) { return r.pos === 'exact' ? 0 : (r.pos === 'street' ? 1 : 2); }

  // the distance select needs a fix; ask for it without leaving the list
  function askLocationThen(cb) {
    locate(function (err, lat, lng, acc) {
      if (err || (acc && acc > ACC_LIMIT)) {
        if ($('distSel')) $('distSel').value = '';
        state.radius = 0;
        cb();
        return;
      }
      state.pos = { lat: lat, lng: lng, label: 'مكانك الحالي', approx: false };
      cb();
    });
  }


  // ---------- language ----------
  var DICT = (window.QareebI18N && window.QareebI18N.dict) || {};
  function isEN() { return state.lang === 'en'; }
  function tr(txt) { return isEN() ? (DICT[txt] || txt) : txt; }

  // the site is generated in Arabic and translated forward: a reload switches
  // direction cleanly instead of trying to un-translate every node
  function applyI18n() {
    if (!isEN()) return;
    var skip = /^(SCRIPT|STYLE|TEXTAREA)$/;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    var n, batch = [];
    while ((n = walker.nextNode())) {
      var p = n.parentNode;
      if (!p || skip.test(p.tagName)) continue;
      var raw = n.nodeValue, key = raw.trim();
      if (!key) continue;
      var hit = DICT[key];
      if (!hit) {
        // "3,592 نتيجة" and "كل الأنواع (3,592)" carry a number around the word
        var m3 = key.match(/^بنجهّز البحث… ([\d,]+) من ([\d,]+)$/);
        var m4 = key.match(/^([\d,]+) نتيجة من ([\d,]+)$/);
        if (m3) hit = 'Preparing search… ' + m3[1] + ' of ' + m3[2];
        else if (m4) hit = m4[1] + ' of ' + m4[2] + ' results';
        if (hit) { if (hit !== key) batch.push([n, raw.replace(key, hit)]); continue; }
        var m = key.match(/^([\d,]+)\s+(نتيجة|مكان|نتائج)$/);
        if (m) hit = m[1] + ' ' + (DICT[m[2]] || m[2]);
        else {
          var m2 = key.match(/^(.*?)\s*\(([\d,]+)\)$/);
          if (m2 && DICT[m2[1]]) hit = DICT[m2[1]] + ' (' + m2[2] + ')';
        }
      }
      if (hit && hit !== key) batch.push([n, raw.replace(key, hit)]);
    }
    batch.forEach(function (b) { b[0].nodeValue = b[1]; });
    var els = document.querySelectorAll('[placeholder],[title],[aria-label]');
    for (var i = 0; i < els.length; i++) {
      ['placeholder', 'title', 'aria-label'].forEach(function (a) {
        var v = els[i].getAttribute(a);
        if (v && DICT[v]) els[i].setAttribute(a, DICT[v]);
      });
    }
  }

  function setLang(lang) {
    state.lang = lang;
    try { localStorage.setItem('qareeb-lang', lang); } catch (e) {}
    var html = document.documentElement;
    html.lang = lang === 'en' ? 'en' : 'ar';
    html.dir = lang === 'en' ? 'ltr' : 'rtl';
    if ($('langBtn')) $('langBtn').textContent = lang === 'en' ? 'ع' : 'EN';
    location.reload();
  }

  // ---------- sharing ----------
  // three drafts, each written for a different person the user might send it to.
  // The site picks one from where the share started; every one ends with the
  // same link so a friend opens the directory itself, not a dead end.
  var SITE_URL = 'https://qareeb-medical.pages.dev/';
  var SITE_NAME = 'قريب — دليل طبي لشبكة نكست كير';
  var SHARE_TEXTS = {
    work: 'لو حد في الشغل أو في القعدة سألك «فين أقرب مستشفى أو دكتور؟» — الدليل ده فيه {N} مكان في القاهرة والجيزة، بتكتب الاسم أو المنطقة وتلاقي المكان ورقمه على طول، من غير تسجيل.\n' + SITE_URL,
    doctor: 'واحد صاحبي كان بيدور على دكتور ومش عارف يبدأ منين، فلقى الدليل ده: عيادات ومعامل وصيدليات ومستشفيات في القاهرة والجيزة، بالاسم أو بالمنطقة، ورقم المكان على طول.\n' + SITE_URL,
    family: 'خلي الدليل ده على تليفونك: أقرب مستشفى وصيدلية، وأرقام المستشفيات في القاهرة والجيزة، ورقم الإسعاف ١٢٣ في أول الشاشة. الحاجة اللي تتمنى متحتاجهاش، بس تبقى في إيدك.\n' + SITE_URL
  };

  function shareTextFor(kind, r) {
    if (kind === 'place' && r) {
      return r.name + (r.area ? ' — ' + r.area : '') + '\n' + (r.address ? r.address + '\n' : '') +
        'من ' + SITE_NAME + '\n' + SITE_URL + '#place=' + encodeURIComponent(r.id);
    }
    var t = SHARE_TEXTS[kind] || SHARE_TEXTS.work;
    return t.replace('{N}', store.total ? num(store.total) : 'آلاف الأماكن');
  }

  function copyLink(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return false; });
    }
    return Promise.resolve(false);
  }

  function toast(msg) {
    var t = $('shareToast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.hidden = true; }, 2600);
  }

  // Web Share on phones; without it, WhatsApp first and a copy button next to it
  function doShare(kind, r) {
    var text = shareTextFor(kind, r);
    if (navigator.share) {
      navigator.share({ title: SITE_NAME, text: text }).catch(function () {});
      return;
    }
    // no Web Share: WhatsApp opens straight away, the link is copied alongside
    // (waiting on the clipboard first could leave the button looking dead)
    var wa = 'https://wa.me/?text=' + encodeURIComponent(text);
    toast('بنفتح واتساب…');
    try { window.open(wa, '_blank', 'noopener'); } catch (e) {}
    copyLink(text).then(function (ok) { if (ok) toast('اللينك اتنسخ كمان'); });
  }

  // ---------- place sheet ----------
  // everything the card leaves out lives here, rendered only when a place is
  // opened, so the list itself stays light
  function rowLine(label, value, cls) {
    if (!value) return '';
    return '<div class="srow' + (cls ? ' ' + cls : '') + '"><span class="sk">' + esc(label) +
      '</span><span class="sv">' + value + '</span></div>';
  }

  function openSheet(r) {
    var wrap = $('placeSheet'), body = $('sheetBody');
    if (!wrap || !body) return;
    var d = distanceFor(r);
    var html = '<h2 id="sheetName">' + esc(r.name) + '</h2>';
    if (r.name_en) html += '<div class="sen" dir="ltr">' + esc(r.name_en) + '</div>';
    // phones: every number, each one a call button
    if (r.phonesN && r.phonesN.length) {
      html += '<div class="sphones">' + r.phonesN.map(function (p) {
        return '<a class="sphone" href="' + p.href + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.6 3.5h3l1.5 4-2 1.4a11.5 11.5 0 0 0 5.5 5.5l1.4-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z"/></svg>' +
          '<span dir="ltr">' + esc(p.label || p.n) + '</span></a>';
      }).join('') + '</div>';
    } else {
      html += '<div class="srow"><span class="sk">التليفون</span><span class="sv muted">الرقم مش متاح</span></div>';
    }

    html += '<div class="stags"><span class="badge t-' + r.type + '">' + TYPE_LABEL[r.type] + '</span>' +
      (r.area ? '<span class="stag">' + esc(r.area) + '</span>' : '') +
      (r.gov ? '<span class="stag">' + esc(r.gov) + '</span>' : '') +
      (d !== null && r.pos !== 'street' ? '<span class="stag">' + (r.pos === 'approx' ? '≈ ' : '') + km(d) + '</span>' : '') +
      '</div>';

    var mapHref2 = mapsHref(r);
    html += '<button class="favrow" type="button" data-k="' + esc(favKey(r)) + '" aria-pressed="' + isFav(r) + '">' +
      HEART + '<span>' + (isFav(r) ? tr('محفوظ في مفضلتي') : tr('أضف إلى مفضلتي')) + '</span></button>';
    html += rowLine('العنوان', r.address
      ? '<a href="' + esc(mapHref2) + '" target="_blank" rel="noopener noreferrer">' + esc(r.address) + '</a>'
      : '<span class="muted">مش متاح</span>');
    html += rowLine('التخصص', esc(r.specialty));
    if (r.svc && r.svc.length) {
      html += '<div class="srow"><span class="sk">الخدمات</span><span class="sv">' +
        r.svc.map(function (x) { return '<span class="stag">' + esc(x) + '</span>'; }).join(' ') + '</span></div>';
    }
    if (r.email) {
      html += rowLine('الإيميل', '<a href="mailto:' + esc(r.email) + '" dir="ltr">' + esc(r.email) + '</a>');
    }
    if (r.web) {
      var href = /^https?:\/\//i.test(r.web) ? r.web : 'https://' + r.web.replace(/^\/+/, '');
      html += rowLine('الموقع', '<a href="' + esc(href) + '" target="_blank" rel="noopener noreferrer" dir="ltr">' + esc(r.web) + '</a>');
    }
    // the sheet's own words, never translated: RN/GN/EN mean what the sheet says
    if (r.covRN) html += rowLine('التغطية', r.covRN === 'Yes' ? 'نعم' : (r.covRN === 'No' ? 'لا' : esc(r.covRN)));
    if (r.covGN && r.covGN !== r.covRN) html += rowLine('التغطية GN', r.covGN === 'Yes' ? 'نعم' : (r.covGN === 'No' ? 'لا' : esc(r.covGN)));
    if (r.net) html += rowLine('الشبكة', esc(r.net));
    if (r.pulse === 'live') html += rowLine('PULSE', 'LIVE');
    else if (r.pulse === 'not_live') html += rowLine('PULSE', 'NOT LIVE');

    html += '<div class="sfoot"><a class="sbtn" href="' + esc(mapHref2) + '" target="_blank" rel="noopener noreferrer">افتح على الخرايط</a>' +
      (firstDialable(r.phonesN) ? '<a class="sbtn primary" href="' + firstDialable(r.phonesN).href + '">اتصل</a>' : '') + '</div>' +
      '<button class="sbshare" type="button" id="sheetShare" data-share="place">ابعت المكان لحد يعرفه</button>';

    body.innerHTML = html;
    wrap.dataset.id = r.id;
    wrap.hidden = false;
    try { history.pushState({ place: r.id }, '', '#place=' + encodeURIComponent(r.id)); } catch (e) {}
    document.body.classList.add('sheetopen');
    var sheet = wrap.querySelector('.sheet');
    if (sheet) { sheet.scrollTop = 0; sheet.focus(); }
  }

  function closeSheet(pop) {
    var wrap = $('placeSheet');
    if (!wrap || wrap.hidden) return;
    wrap.hidden = true;
    document.body.classList.remove('sheetopen');
    if (!pop && location.hash.indexOf('#place=') === 0) {
      try { history.back(); } catch (e) {}
    }
  }

  function openSheetById(id) {
    for (var i = 0; i < store.list.length; i++) if (store.list[i].id === id) return openSheet(store.list[i]);
  }

  function emergencyPool() {
    // every hospital and pharmacy with a coordinate: an emergency screen must
    // never hide a place because a claims system has a status for it
    return store.list.filter(function (r) {
      return (r.type === 'hospital' || r.type === 'pharmacy') && r.lat !== null;
    });
  }

  // LIVE first, then NOT LIVE, then the rows the current sheet does not carry;
  // distance decides the order inside each group
  var PULSE_RANK = { live: 0, not_live: 1, unknown: 2 };
  function pulseRank(r) { return PULSE_RANK[r.pulse] === undefined ? 2 : PULSE_RANK[r.pulse]; }

  function renderEmergency() {
    if (!state.pos) return;
    (function () {
      var items = emergencyPool();
      // real coordinates first: an approximate one can be a kilometre off,
      // so it only fills a gap and is always labelled.
      function pick(type) {
        var pool = items.filter(function (o) { return o.type === type; });
        // a row labelled hospital whose name says مركز/عيادة/معمل is not an
        // emergency destination, whatever its type or service flags say
        if (type === 'hospital') pool = pool.filter(function (o) { return !NOT_HOSPITAL(o.name); });
        return pool
          .map(function (o) { return { o: o, d: haversine(state.pos.lat, state.pos.lng, o.lat, o.lng) }; })
          // nearest first: a hospital 300 m away must not be pushed out by one
          // 15 km away just because its coordinate is a building one. Within
          // 200 m of each other the precise coordinate wins the tie.
          .sort(function (a, b) {
            var ra = pulseRank(a.o), rb = pulseRank(b.o);
            if (ra !== rb) return ra - rb;
            if (Math.abs(a.d - b.d) > 200) return a.d - b.d;
            return (posRank(a.o) - posRank(b.o)) || (a.d - b.d);
          })
          .slice(0, 12);
      }
      var hosp = pick('hospital'), pharm = pick('pharmacy');
      function emList(arr, what) {
        if (!arr.length) return '<div class="empty"><b>مش لاقيين نتايج</b>' + what + '</div>';
        return arr.map(function (x) { return cardHTML(x.o, { d: x.d, em: true }); }).join('');
      }
      $('emHosp').innerHTML = emList(hosp, 'المستشفيات لسه بتتحمّل.') + allBtn('hospital', 'شوف كل المستشفيات القريبة');
      $('emPharm').innerHTML = emList(pharm, 'الصيدليات لسه بتتحمّل.') + allBtn('pharmacy', 'شوف كل الصيدليات القريبة');
      var exactH = hosp.filter(function (x) { return x.o.pos === 'exact'; }).length;
      if ($('emHospNote')) {
        $('emHospNote').textContent = exactH === hosp.length
          ? ''
          : 'من اللي فوق ' + exactH + ' إحداثياتهم مبنى متأكد، والباقي على الشارع أو تقريبي.';
        $('emHospNote').hidden = exactH === hosp.length;
      }
      $('emHospCount').textContent = tr('أقرب') + ' ' + hosp.length;
      $('emPharmCount').textContent = tr('أقرب') + ' ' + pharm.length;
      // the two numbers on this screen must never be confused: 5 shown here,
      // the whole directory count is named next to it.
      if ($('emHospTotal')) {
        $('emHospTotal').textContent = tr('أقرب') + ' ' + hosp.length + ' ' + tr('من') + ' ' + num(typeTotal('hospital')) + ' ' + tr('مستشفى في الدليل');
      }
      if ($('emPharmTotal')) {
        $('emPharmTotal').textContent = tr('أقرب') + ' ' + pharm.length + ' ' + tr('من') + ' ' + num(typeTotal('pharmacy')) + ' ' + tr('صيدلية في الدليل');
      }
      if ($('emStatusNote')) $('emStatusNote').hidden = false;
      $('emNeedLoc').hidden = true;
      $('emBody').hidden = false;
      $('emState').textContent = 'الأقرب لمكانك: ' + state.pos.label;
    })();
  }

  function liveTotal(t) {
    return store.list.filter(function (r) { return r.type === t && r.pulse === 'live'; }).length;
  }

  function typeTotal(t) {
    if (store.counts && store.counts[t]) return store.counts[t];
    return store.list.filter(function (r) { return r.type === t; }).length;
  }

  function allBtn(type, label) {
    return '<button class="em-all" type="button" data-em-all="' + type + '">' + label +
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>';
  }

  // from the emergency screen into the full list: same type filter, nearest
  // first, and the whole type shown rather than the emergency shortlist
  function showAllOfType(type) {
    state.type = type; state.q = '';
    state.gov = ''; state.area = ''; state.spec = '';
    state.limit = 400;
    if (state.pos) state.sort = 'near';
    if ($('q')) $('q').value = '';
    if ($('govSel')) $('govSel').value = '';
    if ($('areaSel')) $('areaSel').value = '';
    if ($('specSel')) $('specSel').value = '';
    if ($('netSel')) $('netSel').value = '';
    if ($('srcSel')) $('srcSel').value = '';
    renderTypeChips();
    renderSortChips();
    setView('search');
    renderSearch();
  }

  function emLocate() {
    $('emState').textContent = 'بنجيب مكانك…';
    locate(function (err, lat, lng) {
      if (err) {
        $('emState').textContent = 'مش قادرين نوصل لمكانك. اختار منطقتك من القايمة وهنعرض أقرب الأماكن ليها.';
        $('emNeedLoc').hidden = false;
        return;
      }
      setPos(lat, lng, 'مكانك الحالي', false);
      renderEmergency();
    });
  }

  // ---------- views ----------
  function setView(v) {
    state.view = v;
    ['search', 'near', 'fav', 'emergency'].forEach(function (name) {
      $('view-' + name).hidden = name !== v;
    });

    document.querySelectorAll('.tabbar button').forEach(function (b) {
      b.setAttribute('aria-current', String(b.getAttribute('data-view') === v));
    });
    document.body.classList.toggle('emergency-on', v === 'emergency');
    if (v === 'emergency' && state.pos) renderEmergency();
    if (v === 'near' && !state.pos) {
      var a = savedArea() ? areaCentre(savedArea()) : null;
      if (a) useArea(savedArea(), true);
      else askGeo(false);
    }
    if (v === 'emergency' && !state.pos) {
      var e = savedArea() ? areaCentre(savedArea()) : null;
      if (e) useArea(savedArea(), true);
    }
    if (v === 'fav') renderFav();
    window.scrollTo({ top: 0, behavior: 'auto' });
  }

  // ---------- theme ----------
  function setTheme(mode) {
    document.body.classList.toggle('dark', mode === 'dark');
    document.body.classList.toggle('light', mode !== 'dark');
    try { localStorage.setItem('qareeb-theme', mode); } catch (e) {}
    var meta = $('themeColor');
    if (meta) meta.setAttribute('content', mode === 'dark' ? '#071310' : '#e8f2ea');
    var icon = $('themeIcon');
    if (icon) {
      icon.innerHTML = mode === 'dark'
        ? '<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5Z" fill="currentColor" stroke="none"/>'
        : '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M18.7 5.3l-1.6 1.6M6.9 17.1l-1.6 1.6"/>';
    }
  }

  // ---------- boot ----------
  // ---------- visitor counter ----------
  function initVisits() {
    var el = $('visits'), n = $('visitsN');
    if (!el || !n) return;
    var cached = null;
    try { cached = localStorage.getItem('qareeb-visits'); } catch (e) {}
    if (cached) { el.hidden = false; n.textContent = num(cached); }
    var counted = false;
    try { counted = sessionStorage.getItem('qareeb-hit') === '1'; } catch (e) {}
    var url = 'https://abacus.jasoncameron.dev/' + (counted ? 'get' : 'hit') + '/qareeb-medical/visits';
    fetch(url, { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('bad'); return r.json(); })
      .then(function (d) {
        if (d && typeof d.value === 'number') {
          el.hidden = false;
          n.textContent = num(d.value);
          try { localStorage.setItem('qareeb-visits', String(d.value)); } catch (e) {}
          if (!counted) { try { sessionStorage.setItem('qareeb-hit', '1'); } catch (e) {} }
        } else {
          el.hidden = false;
          n.textContent = cached ? num(cached) : '—';
        }
      })
      .catch(function () {
        el.hidden = false;
        n.textContent = cached ? num(cached) : '—';
      });
  }

  // ---------- temperature in the header ----------
  // free, keyless (open-meteo). Cached 30 minutes, fetched after the page is
  // usable, and silently absent when the network or the API says no.
  var TEMP_KEY = 'qareeb-temp-v1';
  var TEMP_TTL = 30 * 60 * 1000;

  function govCenter(g) {
    var n = 0, la = 0, ln = 0;
    (store.areaList || []).forEach(function (a) {
      if (a.gov === g && a.centerLat !== null) { la += a.centerLat; ln += a.centerLng; n++; }
    });
    if (!n) return { lat: 30.0444, lng: 31.2357 };
    return { lat: la / n, lng: ln / n };
  }

  function nearestGov(lat, lng) {
    var c = govCenter('القاهرة'), g = govCenter('الجيزة');
    return haversine(lat, lng, c.lat, c.lng) <= haversine(lat, lng, g.lat, g.lng) ? 'القاهرة' : 'الجيزة';
  }

  function paintTemp(v, place) {
    if (!$('temp') || typeof v !== 'number' || !isFinite(v)) return;
    $('tempVal').textContent = Math.round(v) + '°';
    $('tempPlace').textContent = place;
    $('temp').hidden = false;
  }

  function showTemp() {
    if (!$('temp')) return;
    var lat, lng, place;
    if (state.pos) {
      lat = state.pos.lat; lng = state.pos.lng; place = nearestGov(lat, lng);
    } else {
      place = state.gov || 'القاهرة';
      var c = govCenter(place);
      lat = c.lat; lng = c.lng;
    }
    var key = lat.toFixed(2) + ',' + lng.toFixed(2);
    var hit = null;
    try { hit = JSON.parse(localStorage.getItem(TEMP_KEY) || 'null'); } catch (e) {}
    if (hit && hit.key === key && (Date.now() - hit.at) < TEMP_TTL && typeof hit.temp === 'number') {
      paintTemp(hit.temp, place);
      return;
    }
    fetch('https://api.open-meteo.com/v1/forecast?latitude=' + lat.toFixed(3) + '&longitude=' + lng.toFixed(3) + '&current=temperature_2m&timezone=auto')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        var v = j && j.current && j.current.temperature_2m;
        if (typeof v !== 'number') return;
        try { localStorage.setItem(TEMP_KEY, JSON.stringify({ key: key, temp: v, at: Date.now() })); } catch (e) {}
        paintTemp(v, place);
      })
      .catch(function () { /* quiet: no chip rather than an error */ });
  }

  function boot() {
    var saved = null;
    try { saved = localStorage.getItem('qareeb-theme'); } catch (e) {}
    var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    setTheme(dark ? 'dark' : 'light');

    // share the directory itself, not one place: the phone's own share sheet
    // share is part of the page, not a hidden extra: top bar, end of the list,
    // and the place sheet all reach the same helper
    if ($('shareEnd')) $('shareEnd').innerHTML = shareCardHTML();
    if ($('siteShare')) $('siteShare').addEventListener('click', openShareSheet);
    if ($('shareClose')) $('shareClose').addEventListener('click', closeShare);
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-share-close]')) { closeShare(); return; }
      var sb = e.target.closest && e.target.closest('[data-sharecard]');
      if (!sb) return;
      var what = sb.getAttribute('data-sharecard');
      if (what === 'install') {
        openInstall();
      } else if (what === 'share') {
        doShare('family');
      } else if (what === 'copy') {
        copyLink(SITE_URL).then(function (ok) {
          toast(ok ? tr('اللينك اتنسخ') : tr('مش قادر أنسخ اللينك — اختار اللينك بايدك'));
        });
      }
    });
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-share="place"]');
      if (!b) return;
      var id = $('placeSheet') && $('placeSheet').dataset.id;
      var row = null;
      for (var i = 0; i < store.list.length; i++) if (store.list[i].id === id) row = store.list[i];
      doShare('place', row);
    });
    if (isEN()) {
      document.documentElement.lang = 'en';
      document.documentElement.dir = 'ltr';
      document.title = 'Qareeb — a medical directory for Cairo and Giza';
    }
    if ($('langBtn')) {
      $('langBtn').textContent = isEN() ? 'ع' : 'EN';
      $('langBtn').addEventListener('click', function () { setLang(isEN() ? 'ar' : 'en'); });
    }
    (function openFromHash() {
      var m = location.hash.match(/#place=([^&]+)/);
      if (!m) return;
      var id = decodeURIComponent(m[1]);
      var tries = 0;
      // the id can live in any shard, so keep looking until the whole list is in
      (function wait() {
        for (var i = 0; i < store.list.length; i++) {
          if (store.list[i].id === id) { openSheetById(id); return; }
        }
        if (store.ready || tries++ > 160) return;
        setTimeout(wait, 250);
      })();
    })();
    setTimeout(applyI18n, 60);
    if (window.MutationObserver) {
      var mo = new MutationObserver(function () { if (isEN()) applyI18n(); });
      mo.observe(document.body, { childList: true, subtree: true });
    }
    $('themeBtn').addEventListener('click', function () {
      setTheme(document.body.classList.contains('dark') ? 'light' : 'dark');
    });

    var qi = $('q');
    qi.addEventListener('input', debounce(function () {
      state.q = qi.value; state.limit = PAGE; renderSearch();
    }, 120));
    $('clearQ').addEventListener('click', function () {
      qi.value = ''; state.q = ''; state.limit = PAGE; renderSearch(); qi.focus();
    });
    document.addEventListener('click', function (e) {
      var fb = e.target.closest && e.target.closest('.favbtn,.favrow');
      if (fb) {
        e.preventDefault(); e.stopPropagation();
        var k = fb.getAttribute('data-k');
        var row = findByKey(k);
        if (row) toggleFav(row);
        if (fb.classList.contains('favrow') && row) {
          fb.setAttribute('aria-pressed', String(isFav(row)));
          var lbl = fb.querySelector('span');
          if (lbl) lbl.textContent = isFav(row) ? tr('محفوظ في مفضلتي') : tr('أضف إلى مفضلتي');
        }
        return;
      }
      var ob = e.target.closest && e.target.closest('[data-open]');
      if (ob) { openSheetById(ob.getAttribute('data-open')); return; }
      var card = e.target.closest && e.target.closest('.card[data-id]');
      if (card) {
        if (e.target.closest('a')) return;          // the call button keeps calling
        openSheetById(card.getAttribute('data-id'));
        return;
      }
      if (e.target.closest && e.target.closest('[data-sheet-close]')) closeSheet();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeSheet(); closeInstall(); closeShare(); } });
    window.addEventListener('popstate', function () { closeSheet(true); });
    if ($('sheetClose')) $('sheetClose').addEventListener('click', closeSheet);
    if ($('typeSel')) $('typeSel').addEventListener('change', function () {
      state.type = this.value; state.limit = PAGE; renderSearch();
    });
    if ($('distSel')) $('distSel').addEventListener('change', function () {
      var v = parseInt(this.value, 10) || 0;
      state.radius = v;
      state.limit = PAGE;
      if (v && !state.pos) {
        var saved = state.area || savedArea();
        if (saved && areaCentre(saved)) {
          // no permission needed: measure from the area the visitor already has
          useArea(saved, true);
          renderSearch();
          return;
        }
        askLocationThen(function () {
          if (!state.pos && $('distSel')) {
            $('distSel').value = '';
            state.radius = 0;
            $('resHint').textContent = tr('مش عارفين مكانك، فمش هنقدر نفلتر بالمسافة. اختار منطقتك من فوق، أو فعّل إذن الموقع.');
          }
          renderSearch();
        });
        return;
      }
      renderSearch();
    });
    if ($('typeChips')) $('typeChips').addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      state.type = b.getAttribute('data-type'); state.limit = PAGE;
      renderTypeChips(); renderSearch();
    });
    $('areaSel').addEventListener('change', function () {
      state.area = this.value; state.limit = PAGE;
      if (state.radius && this.value && areaCentre(this.value)) { useArea(this.value, true); }
      renderSearch(); renderAreaChips();
    });
    if ($('areaChips')) {
      $('areaChips').addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-area]');
        if (!b) return;
        state.area = b.getAttribute('data-area') || '';
        state.limit = PAGE;
        if ($('areaSel')) $('areaSel').value = state.area;
        renderAreaChips();
        renderSearch();
      });
    }
    if ($('govSel')) $('govSel').addEventListener('change', function () {
      state.gov = this.value;
      if (state.area) {
        var a = store.byArea[state.area];
        if (a && a.gov && state.gov && a.gov !== state.gov) state.area = '';
      }
      state.limit = PAGE;
      buildAreaIndex();
      if ($('areaSel')) $('areaSel').value = state.area || '';
      renderSearch();
      showTemp();
    });
    if ($('specSel')) $('specSel').addEventListener('change', function () { state.spec = this.value; state.limit = PAGE; renderSearch(); });
    if ($('netSel')) $('netSel').addEventListener('change', function () { state.net = this.value; state.limit = PAGE; renderSearch(); });
    if ($('srcSel')) $('srcSel').addEventListener('change', function () { state.src = this.value; state.limit = PAGE; renderSearch(); });
    $('moreBtn').addEventListener('click', function () { state.limit += PAGE; renderSearch(); });
    if ($('areaGuess')) {
      $('areaGuess').addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-area]');
        if (b) { useArea(b.getAttribute('data-area'), false); return; }
        if (e.target.closest && e.target.closest('#agChange')) {
          try { localStorage.removeItem(AREA_KEY); } catch (err) {}
          state.pos = null;
          setView('near');
          askGeo(false);
          if (state.ipPoint) showAreaGuess(nearestAreas(state.ipPoint.lat, state.ipPoint.lng, 3));
        }
      });
    }
    if ($('suggestBtn')) {
      $('suggestBtn').addEventListener('click', function () {
        var t = this.getAttribute('data-type');
        if (!t) return;
        state.type = t; state.q = ''; state.limit = PAGE;
        if ($('q')) $('q').value = '';
        $('suggest').hidden = true;
        renderTypeChips(); renderSearch();
      });
    }

    $('locateBtn').addEventListener('click', function () { askGeo(true); });
    $('manualBtn').addEventListener('click', function () {
      $('manualPick').classList.toggle('hidden');
    });
    $('myArea').addEventListener('change', function () {
      var a = store.byArea[this.value];
      if (!a || a.centerLat === null) return;
      setPos(a.centerLat, a.centerLng, 'مركز منطقة ' + a.name + ' (تقريبي)', true);
      state.pos.area = a.name;
      state.nearShown = NEAR_CHUNK;
      renderNear();
    });
    $('reLocate').addEventListener('click', function () {
      locate(function (err, lat, lng, acc) {
        if (err || (acc && acc > ACC_LIMIT)) {
          state.pos = null;
          $('nearBody').hidden = true;
          $('locateBox').hidden = false;
          locateMessage(err ? 'denied' : 'coarse', acc);
          $('manualPick').classList.remove('hidden');
          return;
        }
        setPos(lat, lng, 'مكانك الحالي', false);
        renderNear();
      });
    });
    $('nearChips').addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      state.nearType = b.getAttribute('data-ntype');
      state.nearLimit = PAGE;
      state.nearShown = NEAR_CHUNK;
      renderNear();
    });
    $('nearMore').addEventListener('click', function () {
      state.nearShown = (state.nearShown || NEAR_CHUNK) + NEAR_CHUNK;
      renderNear();
    });
    if ($('nearDistChips')) {
      $('nearDistChips').addEventListener('click', function (e) {
        var b = e.target.closest('.chip'); if (!b) return;
        state.nearDist = parseFloat(b.getAttribute('data-ndist')) || 0;
        state.nearShown = NEAR_CHUNK;
        renderNear();
      });
    }
    if ($('nearSortChips')) {
      $('nearSortChips').addEventListener('click', function (e) {
        var b = e.target.closest('.chip'); if (!b) return;
        state.nearSortMode = b.getAttribute('data-nsort');
        state.nearLimit = PAGE;
        renderNear();
      });
    }

    $('emLocate').addEventListener('click', emLocate);
    if ($('emAllNear')) $('emAllNear').addEventListener('click', function () {
      setView('near');
      document.querySelectorAll('.tabbar button').forEach(function (tb) {
        if (tb.getAttribute('data-view') === 'near') tb.setAttribute('aria-current', 'true');
        else tb.removeAttribute('aria-current');
      });
      renderNear();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    document.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-em-all]') : null;
      if (!b) return;
      showAllOfType(b.getAttribute('data-em-all'));
    });
    $('emArea').addEventListener('change', function () {
      var a = store.byArea[this.value];
      if (!a || a.centerLat === null) return;
      setPos(a.centerLat, a.centerLng, 'مركز منطقة ' + a.name + ' (تقريبي)', true);
      state.pos.area = a.name;
      renderEmergency();
    });



    document.querySelectorAll('.tabbar button').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-view');
        setView(v);
        if (v === 'emergency') { if (state.pos) renderEmergency(); else emLocate(); }
        if (v === 'near' && !state.pos) {
          $('locateBox').hidden = false;
          $('nearBody').hidden = true;
          locateMessage('idle');
        }
      });
    });

    window.addEventListener('online', function () { $('offline').hidden = true; });
    window.addEventListener('offline', function () { $('offline').hidden = false; });
    if (!navigator.onLine) $('offline').hidden = false;


  // ---------- install sheet: how to put the site on a home screen ----------
  // the header button opens the browser's own prompt where it exists (Android,
  // desktop Chrome) and this drawn guide everywhere else (every iPhone).
  var installDeferred = null;

  var ICON = {
    safari: '<circle cx="48" cy="20" r="12" fill="none" stroke="#8fb8a1" stroke-width="1.6"/>' +
      '<path d="M48 9.4l4.6 8.6-4.6 2.2-4.6-2.2z" fill="#1f8a53"/>' +
      '<circle cx="48" cy="20" r="1.6" fill="#0c2419"/>',
    chrome: '<circle cx="48" cy="20" r="12" fill="none" stroke="#8fb8a1" stroke-width="1.6"/>' +
      '<circle cx="48" cy="20" r="4.4" fill="#1f8a53"/>' +
      '<path d="M48 8.2a11.8 11.8 0 0 1 10.2 5.9H48z" fill="#9cc9ae"/>' +
      '<path d="M58.2 14.1a11.8 11.8 0 0 1-5.1 15.5L48 20z" fill="#d8ecdf"/>',
    share: '<rect x="10" y="9" width="76" height="22" rx="11" fill="none" stroke="#cfe0d6" stroke-width="1.4"/>' +
      '<path d="M26 24.5v-9m-3.4 3.2 3.4-3.2 3.4 3.2" stroke="#8fb8a1" stroke-width="1.5" stroke-linecap="round" fill="none"/>' +
      '<rect x="39.5" y="14" width="17" height="15" rx="4" fill="#eaf6ee" stroke="#1f8a53" stroke-width="1.6"/>' +
      '<path d="M48 23.6v-6m-2.4 2.4L48 17.6l2.4 2.4" stroke="#1f8a53" stroke-width="1.6" stroke-linecap="round" fill="none"/>' +
      '<path d="M66 24.5v-9m3.4 3.2L66 15.5l-3.4 3.2" stroke="#8fb8a1" stroke-width="1.5" stroke-linecap="round" fill="none"/>',
    home: '<rect x="6" y="9" width="84" height="22" rx="8" fill="#eaf6ee" stroke="#1f8a53" stroke-width="1.6"/>' +
      '<rect x="12" y="14" width="12" height="12" rx="3" fill="none" stroke="#1f8a53" stroke-width="1.5"/>' +
      '<path d="M18 16.6v6.8M14.6 20h6.8" stroke="#1f8a53" stroke-width="1.5" stroke-linecap="round"/>' +
      '<rect x="30" y="15.6" width="44" height="3.6" rx="1.8" fill="#b9d8c6"/>' +
      '<rect x="30" y="21.4" width="28" height="3.6" rx="1.8" fill="#d8ecdf"/>',
    dots: '<rect x="10" y="10" width="76" height="20" rx="10" fill="none" stroke="#cfe0d6" stroke-width="1.4"/>' +
      '<rect x="18" y="15" width="26" height="3.4" rx="1.7" fill="#d8ecdf"/>' +
      '<circle cx="72" cy="15.4" r="1.7" fill="#1f8a53"/><circle cx="72" cy="20" r="1.7" fill="#1f8a53"/><circle cx="72" cy="24.6" r="1.7" fill="#1f8a53"/>' +
      '<circle cx="78" cy="20" r="8.4" fill="none" stroke="#1f8a53" stroke-width="1.2" stroke-dasharray="2 2.4"/>',
    menu: '<rect x="6" y="4" width="84" height="32" rx="8" fill="none" stroke="#cfe0d6" stroke-width="1.4"/>' +
      '<rect x="14" y="9" width="34" height="3.4" rx="1.7" fill="#d8ecdf"/>' +
      '<rect x="10" y="15" width="76" height="11" rx="4" fill="#eaf6ee" stroke="#1f8a53" stroke-width="1.4"/>' +
      '<path d="M20 19v4.2m-2.4-1.6L20 24l2.4-2.4M16.6 25.4h6.8" stroke="#1f8a53" stroke-width="1.4" stroke-linecap="round" fill="none"/>' +
      '<rect x="28" y="19" width="36" height="3.2" rx="1.6" fill="#9cc9ae"/>' +
      '<rect x="14" y="30" width="30" height="3.2" rx="1.6" fill="#d8ecdf"/>',
    btn: '<rect x="24" y="10" width="48" height="20" rx="10" fill="#1f8a53"/>' +
      '<rect x="32" y="17.4" width="22" height="5" rx="2.5" fill="#eaf6ee"/>' +
      '<circle cx="62" cy="20" r="4" fill="#eaf6ee"/>',
    monitor: '<rect x="22" y="6" width="52" height="24" rx="4" fill="none" stroke="#8fb8a1" stroke-width="1.6"/>' +
      '<path d="M48 32v4M40 36h16" stroke="#8fb8a1" stroke-width="1.6" stroke-linecap="round"/>' +
      '<path d="M48 12v8m-3-3 3 3 3-3" stroke="#1f8a53" stroke-width="1.6" stroke-linecap="round" fill="none"/>',
    addr: '<rect x="6" y="9" width="84" height="22" rx="11" fill="none" stroke="#cfe0d6" stroke-width="1.4"/>' +
      '<rect x="16" y="15.5" width="40" height="3.6" rx="1.8" fill="#d8ecdf"/>' +
      '<rect x="16" y="21.3" width="26" height="3.4" rx="1.7" fill="#eaf0ec"/>' +
      '<rect x="62" y="13" width="20" height="14" rx="7" fill="#eaf6ee" stroke="#1f8a53" stroke-width="1.4"/>' +
      '<path d="M72 17v6m-2.2-2.2L72 23l2.2-2.2" stroke="#1f8a53" stroke-width="1.4" stroke-linecap="round" fill="none"/>'
  };

  function installArt(kind) {
    return '<span class="istepico"><svg viewBox="0 0 96 40" width="96" height="40" fill="none" aria-hidden="true">' + (ICON[kind] || '') + '</svg></span>';
  }

  var INSTALL_STEPS = {
    ios: [
      ['افتح الموقع في سفاري — على الآيفون لازم سفاري، كروم مش بيعرض الخيار ده.', 'safari'],
      ['دوس على أيقونة المشاركة في الشريط اللي تحت — مربع طالع منه سهم لفوق.', 'share'],
      ['اختار «إضافة إلى الشاشة الرئيسية» من القائمة.', 'home'],
      ['دوس «إضافة» فوق على الشمال.', 'btn']
    ],
    android: [
      ['افتح الموقع في كروم.', 'chrome'],
      ['دوس على النقط التلاتة فوق على اليمين.', 'dots'],
      ['اختار «تثبيت التطبيق»، ولو مش لاقيها اختار «إضافة إلى الشاشة الرئيسية».', 'menu'],
      ['دوس «تثبيت».', 'btn']
    ],
    desktop: [
      ['افتح الموقع في كروم أو إيدج على الكمبيوتر.', 'monitor'],
      ['دوس على أيقونة التثبيت في شريط العنوان، أو من قائمة النقط التلاتة اختار «تثبيت قريب».', 'addr'],
      ['دوس «تثبيت» في النافذة اللي بتطلع.', 'btn']
    ]
  };

  function installHTML(tab) {
    var steps = INSTALL_STEPS[tab] || INSTALL_STEPS.ios;
    var html = '<h2 id="installTitle">' + tr('ثبّت «قريب» على شاشتك') + '</h2>' +
      '<p class="sen">' + tr('يفتح زي أي تطبيق، من غير متجر ومن غير تسجيل.') + '</p>' +
      '<div class="itabs" role="tablist">' +
        ['ios', 'android', 'desktop'].map(function (k) {
          return '<button class="itab' + (k === tab ? ' on' : '') + '" type="button" role="tab" aria-selected="' +
            (k === tab) + '" data-itab="' + k + '">' + tr(k === 'ios' ? 'آيفون' : (k === 'android' ? 'أندرويد' : 'كمبيوتر')) + '</button>';
        }).join('') + '</div>' +
      '<div class="isteps" role="tabpanel">';
    steps.forEach(function (st, i) {
      html += '<div class="istep"><span class="istepn">' + num(i + 1) + '</span><p>' + tr(st[0]) + '</p>' + installArt(st[1]) + '</div>';
    });
    html += '</div>';
    if (installDeferred) {
      html += '<button class="iprompt" id="installPromptBtn" type="button">' + tr('ثبّت دلوقتي') + '</button>';
    }
    html += '<p class="idone">' + tr('هتلاقي أيقونة «قريب» على شاشتك زي أي تطبيق.') + '</p>';
    return html;
  }

  function openInstall(tab) {
    var wrap = $('installSheet');
    if (!wrap) return;
    if (!tab) {
      var ua = navigator.userAgent || '';
      tab = /iPhone|iPad|iPod/i.test(ua) ? 'ios' : (/Android/i.test(ua) ? 'android' : 'desktop');
    }
    $('installBody').innerHTML = installHTML(tab);
    wrap.hidden = false;
    document.body.classList.add('sheetopen');
  }

  function closeInstall() {
    var wrap = $('installSheet');
    if (!wrap || wrap.hidden) return;
    wrap.hidden = true;
    document.body.classList.remove('sheetopen');
  }

  // ---------- share card: QR + install + share + copy ----------
  // the same card sits at the end of the list and inside the sheet the top-bar
  // «شارك» button opens, so the QR is one tap away from anywhere on the page

  function shareCardHTML() {
    return '<div class="sharecard">' +
      '<h3 class="sch">' + tr('شارك الموقع') + '</h3>' +
      '<p class="scnote">' + tr('امسح الكود بكاميرا الموبايل، أو ابعت اللينك لحد يحب يحفظ الدليل.') + '</p>' +
      '<div class="scrow">' +
        '<div class="scbtns">' +
          '<button class="scbtn primary" type="button" data-sharecard="install">' +
            '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m0 0 4-4m-4 4-4-4M5 20h14"/></svg>' +
            '<span>' + tr('ثبّت التطبيق') + '</span></button>' +
          '<button class="scbtn" type="button" data-sharecard="share">' +
            '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15.5V4.2"/><path d="m8.2 7.6 3.8-3.8 3.8 3.8"/><path d="M5.4 13.4v5.2a1.6 1.6 0 0 0 1.6 1.6h10a1.6 1.6 0 0 0 1.6-1.6v-5.2"/></svg>' +
            '<span>' + tr('شارك') + '</span></button>' +
          '<button class="scbtn ghost" type="button" data-sharecard="copy"><span>' + tr('انسخ الرابط') + '</span></button>' +
        '</div>' +
        '<img class="qrimg" src="qr-site.svg" width="124" height="124" alt="' + tr('كود QR لموقع قريب') + '" loading="lazy" decoding="async">' +
      '</div>' +
      '</div>';
  }

  function openShareSheet() {
    var wrap = $('shareSheet');
    if (!wrap) return;
    $('shareBody').innerHTML = shareCardHTML();
    wrap.hidden = false;
    document.body.classList.add('sheetopen');
  }

  function closeShare() {
    var wrap = $('shareSheet');
    if (!wrap || wrap.hidden) return;
    wrap.hidden = true;
    document.body.classList.remove('sheetopen');
  }

    // install: the button always opens something. where the browser has its own
    // prompt (Android, desktop Chrome) it opens that; everywhere else, the guide
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault();
      installDeferred = e;
    });
    window.addEventListener('appinstalled', function () {
      installDeferred = null;
      var b = $('installBtn'); if (b) b.hidden = true;
      toast(tr('اتثبت على شاشتك — هتلاقي أيقونة «قريب» زي أي تطبيق.'));
    });
    try {
      if (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) {
        var ib = $('installBtn'); if (ib) ib.hidden = true;
      }
    } catch (e) {}
    // the button always opens the guide; when the browser can install natively the
    // guide shows its own «ثبّت دلوقتي» button, so the tap never looks dead
    if ($('installBtn')) $('installBtn').addEventListener('click', function () { openInstall(); });
    if ($('installClose')) $('installClose').addEventListener('click', closeInstall);
    document.addEventListener('click', function (e) {
      if (e.target.closest && e.target.closest('[data-install-close]')) { closeInstall(); return; }
      var tb = e.target.closest && e.target.closest('.itab');
      if (tb && $('installSheet') && !$('installSheet').hidden) { openInstall(tb.getAttribute('data-itab')); return; }
      if (e.target.closest && e.target.closest('#installPromptBtn') && installDeferred) {
        installDeferred.prompt(); installDeferred = null;
      }
    });

    // card actions (cards are re-rendered as HTML, so delegate from the document)
    document.addEventListener('click', function (e) {
      var sh = e.target.closest('.sharebtn');
      if (sh && navigator.share) {
        var rs = findByKey(sh.getAttribute('data-k'));
        if (rs) { e.preventDefault(); shareRecord(rs); }
      }
    });

    if ($('sortChips')) {
      $('sortChips').addEventListener('click', function (e) {
        var b = e.target.closest('.chip'); if (!b) return;
        var v = b.getAttribute('data-sort');
        if (v === 'near' && !state.pos) {
          setView('near');
          document.querySelectorAll('.tabbar button').forEach(function (tb) {
            if (tb.getAttribute('data-view') === 'near') tb.setAttribute('aria-current', 'true');
            else tb.removeAttribute('aria-current');
          });
          $('locateBox').hidden = false;
          $('manualPick').classList.remove('hidden');
          locateMessage('idle');
          return;
        }
        state.sort = v;
        state.limit = PAGE;
        renderSortChips();
        renderSearch();
      });
    }

    // never in the way of the first paint
    var kickTemp = function () { setTimeout(showTemp, 600); };
    if (document.readyState === 'complete') kickTemp();
    else window.addEventListener('load', kickTemp);

    loadFav();
    renderSortChips();
    renderTypeChips();
    loadData();
    initVisits();
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {});
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
