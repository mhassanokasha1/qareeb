/* ===========================================================
   قريب — دليل طبي للقاهرة والجيزة
   Vanilla JS, no framework, no dependencies.
   =========================================================== */
(function () {
  'use strict';

  var TYPE_LABEL = {
    hospital: 'مستشفى', clinic: 'عيادة', lab: 'معمل تحاليل', pharmacy: 'صيدلية',
    dental: 'أسنان', optics: 'بصريات', physio: 'علاج طبيعي', imaging: 'أشعة', other: 'مرفق طبي'
  };
  var TYPE_ORDER = ['hospital', 'clinic', 'lab', 'pharmacy', 'dental', 'optics', 'physio', 'imaging', 'other'];
  var PAGE = 24;
  var DATA_V = '5';   // bump when the dataset is rebuilt

  var store = {
    list: [],
    loaded: 0,
    total: 0,
    ready: false,
    shards: 0,
    done: 0,
    byArea: {},
    areaList: []
  };

  var state = {
    view: 'search',
    q: '',
    type: 'all',
    gov: '',
    area: '',
    spec: '',
    limit: PAGE,
    pos: null,          // {lat,lng,label,approx}
    nearType: 'all',
    nearLimit: PAGE,
    nearSort: []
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
    if (d.length === 11 && /^01[0125]/.test(d)) return { href: '+20' + d.slice(1), label: d, kind: 'mobile' };
    if (d.length === 10 && /^1[0125]/.test(d)) return { href: '+20' + d, label: '0' + d, kind: 'mobile' };
    if (d.length === 9 && /^[23]/.test(d)) return { href: '+20' + d, label: '0' + d, kind: 'landline' };
    if (d.length === 8 && /^[23]/.test(d)) return { href: '+202' + d, label: '02' + d, kind: 'landline' };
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
    physio: ['علاج', 'طبيعي'],
    imaging: ['اشعه', 'مركز']
  };
  var STOP = { 'في': 1, 'من': 1, 'علي': 1, 'على': 1, 'عن': 1, 'و': 1, 'ب': 1, 'ال': 1, 'مع': 1, 'قريب': 1, 'جنب': 1 };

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
    var type = String(o.type || '').toLowerCase();
    if (TYPE_LABEL[type] === undefined) type = 'clinic';
    var lat = typeof o.lat === 'number' ? o.lat : parseFloat(o.lat);
    var lng = typeof o.lng === 'number' ? o.lng : parseFloat(o.lng);
    if (!isFinite(lat) || !isFinite(lng)) { lat = null; lng = null; }
    var pos = o.pos === 'exact' || o.pos === 'approx' ? o.pos : (lat === null ? 'none' : 'exact');
    if (lat === null) pos = 'none';
    var rec = {
      name: name,
      name_en: (o.name_en || '').trim(),
      type: type,
      specialty: (o.specialty || '').trim(),
      address: (o.address || '').trim(),
      area: (o.area || '').trim(),
      gov: (o.governorate || o.gov || '').trim(),
      phones: phones,
      lat: lat, lng: lng, pos: pos,
      _s: ''
    };
    rec.phonesN = phones.map(function (p) {
      var np = normPhone(p.n);
      if (!np || !np.href) return null;
      np.kind = p.kind || np.kind;
      return np;
    }).filter(Boolean);
    var hay = [rec.name, rec.name_en, rec.area, rec.specialty, TYPE_LABEL[rec.type], rec.address].concat(TYPE_WORDS[rec.type] || []);
    rec.chain = o.chain || '';
    rec.er = !!o.er; rec.ip = !!o.ip;
    rec._s = norm(hay.join(' ')) + ' ' + rec.phonesN.map(function (p) { return p.label; }).join(' ');
    rec._w = ' ' + rec._s.split(/[^\w\u0600-\u06FF]+/).filter(Boolean).join(' ') + ' ';
    return rec;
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
      if (r) store.list.push(r);
    }
    store.loaded = store.list.length;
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
    Object.keys(map).forEach(function (k) {
      var a = map[k];
      a.c = a.ex;
      a.centerLat = a.ex ? a.lat / a.ex : (a.all ? a.allLat / a.all : null);
      a.centerLng = a.ex ? a.lng / a.ex : (a.all ? a.allLng / a.all : null);
      out.push(a);
    });
    out.sort(function (x, y) { return x.name.localeCompare(y.name, 'ar'); });
    store.areaList = out;
    store.byArea = map;
    fillAreaSelects(out);
    fillSpecSelect();
  }

  function fillAreaSelects(areas) {
    var opts = areas.map(function (a) {
      return '<option value="' + esc(a.name) + '">' + esc(a.name) + ' (' + num(a.n) + ')</option>';
    }).join('');
    ['areaSel', 'myArea', 'emArea'].forEach(function (id) {
      var el = $(id);
      if (!el) return;
      var keep = el.value;
      var head = el.options[0].outerHTML;
      el.innerHTML = head + opts;
      if (keep) el.value = keep;
    });
  }

  function fillSpecSelect() {
    var counts = {};
    store.list.forEach(function (r) { if (r.specialty) counts[r.specialty] = (counts[r.specialty] || 0) + 1; });
    var list = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
    var el = $('specSel');
    var keep = el.value;
    el.innerHTML = '<option value="">كل التخصصات</option>' + list.map(function (s) {
      return '<option value="' + esc(s) + '">' + esc(s) + ' (' + num(counts[s]) + ')</option>';
    }).join('');
    if (keep) el.value = keep;
  }

  function renderTypeChips() {
    var counts = { all: store.loaded };
    store.list.forEach(function (r) { counts[r.type] = (counts[r.type] || 0) + 1; });
    var html = '<button class="chip" data-type="all" aria-pressed="' + (state.type === 'all') + '">الكل <span class="n">' + num(counts.all) + '</span></button>';
    TYPE_ORDER.forEach(function (t) {
      html += '<button class="chip" data-type="' + t + '" aria-pressed="' + (state.type === t) + '">' +
        TYPE_LABEL[t] + ' <span class="n">' + num(counts[t] || 0) + '</span></button>';
    });
    $('typeChips').innerHTML = html;
  }

  function loadData() {
    fetch('data/manifest.json?dv=' + DATA_V, { cache: 'no-cache' })
      .then(function (r) { return r.json(); })
      .then(function (m) {
        store.total = m.total || 0;
        store.shards = (m.shards || []).length;
        $('heroStat').innerHTML = '<span class="dot" aria-hidden="true"></span><b>' + num(store.total) + '</b> مكان في القاهرة والجيزة';
        var files = m.shards.map(function (s) { return s.file; });
        // one shard first, the rest after the page is idle: the list is usable
        // before the second request is even made.
        fetchShard(files[0]).then(function () {
          var rest = files.slice(1), i = 0;
          function next() { if (i >= rest.length) return; fetchShard(rest[i++]).then(next); }
          var kick = function () { setTimeout(next, 300); };
          if ('requestIdleCallback' in window) requestIdleCallback(kick, { timeout: 2500 });
          else window.addEventListener('load', kick);
        });
      })
      .catch(function () {
        $('resCount').textContent = 'مش قادرين نحمّل الدليل دلوقتي.';
        $('loadbar').hidden = true;
      });
  }

  function fetchShard(file) {
    return fetch('data/' + file + '?dv=' + DATA_V, { cache: 'force-cache' })
      .then(function (r) { return r.json(); })
      .then(function (arr) {
        if (Array.isArray(arr)) addRecords(arr);
        store.done++;
        afterShard();
      })
      .catch(function () { store.done++; afterShard(); return null; });
  }

  var afterShard = debounce(function () {
    buildAreaIndex();
    validateCoords();
    renderTypeChips();
    if (state.view === 'search') renderSearch();
    if (state.view === 'near' && state.pos) renderNear();
    if (state.view === 'emergency' && state.pos) renderEmergency();
    var pct = store.shards ? Math.round((store.done / store.shards) * 100) : 0;
    var bar = $('loadbar');
    if (store.done < store.shards) {
      bar.hidden = false;
      bar.firstElementChild.style.width = pct + '%';
      $('resHint').textContent = 'بنكمّل تحميل الدليل… ' + num(store.loaded) + ' من ' + num(store.total);
    } else {
      bar.hidden = true;
      $('resHint').textContent = '';
      store.ready = true;
    }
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
  function matches(r, groups) {
    for (var i = 0; i < groups.length; i++) {
      var g = groups[i], hit = false;
      for (var j = 0; j < g.length; j++) {
        var t = g[j];
        if (/^[0-9+]+$/.test(t)) { if (r._s.indexOf(t) > -1) { hit = true; break; } }
        else if (t.length >= 4 ? r._w.indexOf(' ' + t) > -1 : r._w.indexOf(' ' + t + ' ') > -1) { hit = true; break; }
      }
      if (!hit) return false;
    }
    return true;
  }

  function score(r, q) {
    if (!q) return 0;
    var n = norm(r.name);
    if (n === q) return 100;
    if (n.indexOf(q) === 0) return 80;
    if (n.indexOf(q) > -1) return 60;
    if (norm(r.area).indexOf(q) === 0) return 40;
    return 20;
  }

  function filtered() {
    var raw = state.q ? norm(state.q).split(' ').filter(Boolean) : [];
    var tokens = expand(raw);
    var q = raw.join(' ');
    var out = [];
    for (var i = 0; i < store.list.length; i++) {
      var r = store.list[i];
      if (state.type !== 'all' && r.type !== state.type) continue;
      if (state.gov && r.gov !== state.gov) continue;
      if (state.area && r.area !== state.area) continue;
      if (state.spec && r.specialty !== state.spec) continue;
      if (tokens.length && !matches(r, tokens)) continue;
      out.push(r);
    }
    if (q) {
      out.sort(function (a, b) { return score(b, q) - score(a, q) || a.name.localeCompare(b.name, 'ar'); });
    } else {
      out.sort(function (a, b) { return a.name.localeCompare(b.name, 'ar'); });
    }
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

  function distChip(r, d) {
    var approx = r.pos === 'approx';
    var label, cls = 'dist maps';
    if (d !== null) {
      label = (approx ? '≈ ' : '') + km(d) + (approx ? ' · تقريبي' : '');
      if (approx) cls += ' approx';
    } else if (approx) {
      label = '≈ موقع تقريبي'; cls += ' approx';
    } else if (r.pos === 'none') {
      label = 'موقع غير متاح'; cls += ' approx';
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

  function cardHTML(r) {
    var d = distanceFor(r);
    var approx = r.pos === 'approx';
    var meta = [];
    if (r.specialty && r.specialty !== TYPE_LABEL[r.type]) meta.push(esc(r.specialty));
    if (r.area) meta.push(esc(r.area));
    if (r.gov) meta.push(esc(r.gov));
    var phone = firstDialable(r.phonesN);
    var distHTML = distChip(r, d);
    var callHTML = phone
      ? '<a class="callbtn" href="' + phone.href + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.6 3.5h3l1.5 4-2 1.4a11.5 11.5 0 0 0 5.5 5.5l1.4-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z"/></svg>' + (phone.kind === 'hotline' ? 'خط ساخن' : 'اتصال') + '</a>'
      : '<span class="callbtn ghost">مفيش رقم</span>';

    return '<article class="card">' +
      '<div class="top"><h3>' + esc(r.name) + '</h3><span class="badge t-' + r.type + '">' + TYPE_LABEL[r.type] + '</span></div>' +
      (meta.length ? '<div class="meta">' + meta.join('<span class="dot">·</span>') + '</div>' : '') +
      (r.address ? '<div class="addr">' + esc(r.address) + '</div>' : '') +
      '<div class="foot">' + distHTML + '<span class="spacer"></span>' + callHTML + '</div>' +
      '</article>';
  }

  // one chain must not flood a list: at most two branches of the same chain
  function capChains(list, limit) {
    var seen = {}, out = [];
    for (var i = 0; i < list.length && out.length < limit; i++) {
      var r = list[i];
      if (r.chain) {
        seen[r.chain] = (seen[r.chain] || 0) + 1;
        if (seen[r.chain] > 2) continue;
      }
      out.push(r);
    }
    return out;
  }

  function renderSearch() {
    var list = filtered();
    var slice = capChains(list, state.limit);
    $('results').innerHTML = slice.map(cardHTML).join('') ||
      '<div class="empty"><b>مفيش نتائج</b>جرّب اسم تاني، أو غيّر النوع أو المنطقة.</div>';
    $('resCount').innerHTML = store.loaded
      ? '<b>' + num(list.length) + '</b> نتيجة'
      : 'بنحمّل الدليل…';
    $('moreBtn').hidden = list.length <= state.limit;
    $('clearQ').hidden = !state.q;
  }

  // ---------- nearest ----------
  function setPos(lat, lng, label, approx) {
    state.pos = { lat: lat, lng: lng, label: label, approx: !!approx };
    $('posText').textContent = label;
    $('locateBox').hidden = true;
    $('nearBody').hidden = false;
    renderNear();
  }

  function locate(cb) {
    if (!navigator.geolocation) { cb(new Error('unsupported')); return; }
    navigator.geolocation.getCurrentPosition(function (p) {
      cb(null, p.coords.latitude, p.coords.longitude);
    }, function (e) { cb(e); }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
  }

  function sortByDistance() {
    var out = store.list.filter(function (r) { return r.lat !== null && (state.nearType === 'all' || r.type === state.nearType); })
      .map(function (r) {
        return { r: r, d: haversine(state.pos.lat, state.pos.lng, r.lat, r.lng) };
      });
    out.sort(function (a, b) { return a.d - b.d; });
    return out;
  }

  function nearCard(item) {
    var r = item.r, approx = r.pos === 'approx';
    var meta = [];
    if (r.specialty && r.specialty !== TYPE_LABEL[r.type]) meta.push(esc(r.specialty));
    if (r.area) meta.push(esc(r.area));
    var phone = firstDialable(r.phonesN);
    return '<article class="card">' +
      '<div class="top"><h3>' + esc(r.name) + '</h3><span class="badge t-' + r.type + '">' + TYPE_LABEL[r.type] + '</span></div>' +
      (meta.length ? '<div class="meta">' + meta.join('<span class="dot">·</span>') + '</div>' : '') +
      (r.address ? '<div class="addr">' + esc(r.address) + '</div>' : '') +
      '<div class="foot">' + distChip(r, item.d) +
      '<span class="spacer"></span>' +
      (phone ? '<a class="callbtn" href="' + phone.href + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.6 3.5h3l1.5 4-2 1.4a11.5 11.5 0 0 0 5.5 5.5l1.4-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z"/></svg>اتصال</a>' : '') +
      '</div></article>';
  }

  function renderNear() {
    if (!state.pos) return;
    var all = sortByDistance();
    var exact = all.filter(function (x) { return x.r.pos === 'exact'; });
    var approx = all.filter(function (x) { return x.r.pos === 'approx'; });
    var lim = state.nearLimit;
    var ex = exact.slice(0, lim);
    var ap = approx.slice(0, Math.max(6, Math.round(lim / 2)));
    var html = '';
    if (ex.length) {
      html += '<div class="grouphead">مواقع دقيقة (' + num(exact.length) + ')</div>';
      html += ex.map(nearCard).join('');
    }
    if (ap.length) {
      html += '<div class="grouphead">مواقع تقريبية</div>' +
        '<div class="groupnote">دول مش عندهم إحداثيات في الدليل، فالمسافة محسوبة من مركز المنطقة — مش من العنوان بالظبط.</div>';
      html += ap.map(nearCard).join('');
    }
    $('nearResults').innerHTML = html || '<div class="empty"><b>مفيش نتائج</b>جرّب نوع تاني.</div>';
    $('nearCount').innerHTML = '<b>' + num(all.length) + '</b> نتيجة قريبة';
    $('nearMore').hidden = (exact.length <= lim && approx.length <= ap.length);
    var counts = { all: store.list.length };
    store.list.forEach(function (r) { counts[r.type] = (counts[r.type] || 0) + 1; });
    if (!$('nearChips').childNodes.length) {
      var ch = '<button class="chip" data-ntype="all" aria-pressed="true">الكل</button>';
      TYPE_ORDER.forEach(function (t) {
        ch += '<button class="chip" data-ntype="' + t + '" aria-pressed="false">' + TYPE_LABEL[t] + '</button>';
      });
      $('nearChips').innerHTML = ch;
    }
    $('nearChips').querySelectorAll('.chip').forEach(function (c) {
      c.setAttribute('aria-pressed', String(c.getAttribute('data-ntype') === state.nearType));
    });
  }

  // ---------- emergency ----------
  function emergencyPool() {
    return store.list.filter(function (r) {
      return (r.type === 'hospital' || r.type === 'pharmacy') && r.lat !== null;
    }).map(function (r) {
      var p = firstDialable(r.phonesN);
      return { name: r.name, address: r.address, area: r.area, gov: r.gov, type: r.type, lat: r.lat, lng: r.lng, pos: r.pos,
               er: r.er, ip: r.ip,
               phones: p ? [p.label] : [], href: p ? p.href : null };
    });
  }

  function emCard(o, d) {
    var approx = o.pos === 'approx';
    var phone = o.href;
    var meta = [esc(o.area), esc(o.gov)].filter(Boolean).join('<span class="sep">·</span>');
    return '<article class="em-card">' +
      '<div class="nm">' + esc(o.name) + '</div>' +
      '<div class="mt">' + (d !== null ? (approx ? '≈ ' : '') + km(d) + (approx ? ' (تقريبي)' : '') : '') +
        (meta ? '<span class="sep">·</span>' + meta : '') +
        '<a class="em-map" href="' + mapsHref(o) + '" target="_blank" rel="noopener noreferrer" aria-label="افتح المكان على الخرايط">' + PIN + 'الخرايط</a></div>' +
      (phone
        ? '<a class="em-callbtn" href="' + phone + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6.6 3.5h3l1.5 4-2 1.4a11.5 11.5 0 0 0 5.5 5.5l1.4-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z"/></svg>اتصل ' + esc(o.phones[0]) + '</a>'
        : '<span class="em-callbtn disabled">مفيش رقم في الدليل</span>') +
      '</article>';
  }

  function renderEmergency() {
    if (!state.pos) return;
    (function () {
      var items = emergencyPool();
      // real coordinates first: an approximate one can be a kilometre off,
      // so it only fills a gap and is always labelled.
      function pick(type) {
        var pool = items.filter(function (o) { return o.type === type; })
          .map(function (o) { return { o: o, d: haversine(state.pos.lat, state.pos.lng, o.lat, o.lng) }; })
          .sort(function (a, b) { return a.d - b.d; });
        // for hospitals, a row without an emergency room or inpatient service is
        // not an emergency destination, whatever its type says
        if (type === 'hospital') {
          // only places that actually take emergencies: ER or inpatient service.
          // if the flags are missing for a row we still never show anything that
          // is not a hospital; we just top up from hospitals we already have.
          var er = pool.filter(function (x) { return x.o.er || x.o.ip; });
          if (er.length < 3) {
            var have = {};
            er.forEach(function (x) { have[x.o.name] = 1; });
            pool.forEach(function (x) { if (er.length < 3 && !have[x.o.name]) { have[x.o.name] = 1; er.push(x); } });
          }
          pool = er;
        }
        var exact = pool.filter(function (x) { return x.o.pos === 'exact'; });
        var approx = pool.filter(function (x) { return x.o.pos !== 'exact'; });
        var out = exact.slice(0, 3);
        if (out.length < 3) out = out.concat(approx.slice(0, 3 - out.length));
        return out;
      }
      var hosp = pick('hospital'), pharm = pick('pharmacy');
      $('emHosp').innerHTML = hosp.map(function (x) { return emCard(x.o, x.d); }).join('') ||
        '<p class="em-note">مفيش مستشفيات محمّلة.</p>';
      $('emPharm').innerHTML = pharm.map(function (x) { return emCard(x.o, x.d); }).join('') ||
        '<p class="em-note">مفيش صيدليات محمّلة.</p>';
      $('emHospCount').textContent = 'أقرب 3';
      $('emPharmCount').textContent = 'أقرب 3';
      $('emNeedLoc').hidden = true;
      $('emBody').hidden = false;
      $('emState').textContent = 'الأقرب لمكانك: ' + state.pos.label;
    })();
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
    ['search', 'near', 'emergency'].forEach(function (name) {
      $('view-' + name).hidden = name !== v;
    });

    document.querySelectorAll('.tabbar button').forEach(function (b) {
      b.setAttribute('aria-current', String(b.getAttribute('data-view') === v));
    });
    document.body.classList.toggle('emergency-on', v === 'emergency');
    if (v === 'emergency' && state.pos) renderEmergency();
    if (v === 'near' && !state.pos) { /* wait for the button */ }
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
  function boot() {
    var saved = null;
    try { saved = localStorage.getItem('qareeb-theme'); } catch (e) {}
    var dark = saved ? saved === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches;
    setTheme(dark ? 'dark' : 'light');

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
    $('typeChips').addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      state.type = b.getAttribute('data-type'); state.limit = PAGE;
      renderTypeChips(); renderSearch();
    });
    $('areaSel').addEventListener('change', function () { state.area = this.value; state.limit = PAGE; renderSearch(); });
    $('govSel').addEventListener('change', function () { state.gov = this.value; state.limit = PAGE; renderSearch(); });
    $('specSel').addEventListener('change', function () { state.spec = this.value; state.limit = PAGE; renderSearch(); });
    $('moreBtn').addEventListener('click', function () { state.limit += PAGE; renderSearch(); });

    $('locateBtn').addEventListener('click', function () {
      $('locateBox').querySelector('p').textContent = 'بنجيب مكانك…';
      locate(function (err, lat, lng) {
        if (err) {
          $('locateBox').querySelector('p').textContent = 'مش قادرين نوصل لمكانك. اختار منطقتك من تحت وهنحسب من مركزها.';
          $('manualPick').classList.remove('hidden');
          return;
        }
        setPos(lat, lng, 'مكانك الحالي', false);
      });
    });
    $('manualBtn').addEventListener('click', function () {
      $('manualPick').classList.toggle('hidden');
    });
    $('myArea').addEventListener('change', function () {
      var a = store.byArea[this.value];
      if (!a || a.centerLat === null) return;
      setPos(a.centerLat, a.centerLng, 'مركز منطقة ' + a.name + ' (تقريبي)', true);
    });
    $('reLocate').addEventListener('click', function () {
      locate(function (err, lat, lng) {
        if (!err) setPos(lat, lng, 'مكانك الحالي', false);
      });
    });
    $('nearChips').addEventListener('click', function (e) {
      var b = e.target.closest('.chip'); if (!b) return;
      state.nearType = b.getAttribute('data-ntype');
      state.nearLimit = PAGE;
      renderNear();
    });
    $('nearMore').addEventListener('click', function () { state.nearLimit += PAGE; renderNear(); });

    $('emLocate').addEventListener('click', emLocate);
    $('emArea').addEventListener('change', function () {
      var a = store.byArea[this.value];
      if (!a || a.centerLat === null) return;
      setPos(a.centerLat, a.centerLng, 'مركز منطقة ' + a.name + ' (تقريبي)', true);
      renderEmergency();
    });



    document.querySelectorAll('.tabbar button').forEach(function (b) {
      b.addEventListener('click', function () {
        var v = b.getAttribute('data-view');
        setView(v);
        if (v === 'emergency') { if (state.pos) renderEmergency(); else emLocate(); }
      });
    });

    window.addEventListener('online', function () { $('offline').hidden = true; });
    window.addEventListener('offline', function () { $('offline').hidden = false; });
    if (!navigator.onLine) $('offline').hidden = false;

    // install prompt
    var deferred = null;
    window.addEventListener('beforeinstallprompt', function (e) {
      e.preventDefault(); deferred = e;
      $('installBtn').hidden = false;
    });
    $('installBtn').addEventListener('click', function () {
      if (!deferred) return;
      deferred.prompt();
      deferred = null;
      $('installBtn').hidden = true;
    });

    renderTypeChips();
    loadData();
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {});
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
