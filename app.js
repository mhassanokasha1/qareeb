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
  var DATA_V = '12';   // bump when the dataset is rebuilt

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
    ignoreText: false,
    autoType: null,
    src: '',
    limit: PAGE,
    pos: null,          // {lat,lng,label,approx}
    nearType: 'all',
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
    if (d.length === 11 && /^01[0125]/.test(d)) return { href: '+20' + d.slice(1), label: d, kind: 'mobile' };
    if (d.length === 10 && /^1[0125]/.test(d)) return { href: '+20' + d, label: '0' + d, kind: 'mobile' };
    if (d.length === 10 && /^02/.test(d)) return { href: '+20' + d.slice(1), label: d, kind: 'landline' };
    if (d.length === 10 && /^2/.test(d)) return { href: '+20' + d, label: '0' + d, kind: 'landline' };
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
      np.kind = p.kind || np.kind;
      return np;
    }).filter(Boolean);
    // the sheets' own name for the area is searchable too, while the card and
    // the filter keep the site's area name
    rec.areaAlt = String(o.areaAlt || '').trim();
    var hay = [rec.name, rec.name_en, rec.area, rec.areaAlt, rec.specialty, TYPE_LABEL[rec.type], rec.address].concat(TYPE_WORDS[rec.type] || []);
    var net = String(o.networkType || o.network_type || o.network || '').trim().toUpperCase();
    rec.net = (net === 'RN' || net === 'GN' || net === 'EN') ? net : '';
    rec.src = String(o.source || '').trim();
    rec.chain = o.chain || '';
    rec.er = !!o.er; rec.ip = !!o.ip;
    // a rating only ever comes from the data; never invented here
    rec.rating = (typeof o.rating === 'number' && o.rating > 0) ? o.rating : null;
    rec.ratingCount = (typeof o.ratingCount === 'number') ? o.ratingCount : (typeof o.rating_count === 'number' ? o.rating_count : null);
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
      if (r) {
        store.list.push(r);
        if (r.net) store.hasNet = true;
        if (r.src && store.srcList.indexOf(r.src) === -1) store.srcList.push(r.src);
        if (r.src) store.hasSrc = true;
      }
    }
    store.loaded = store.list.length;
    syncOptionalFilters();
  }

  // the network and source controls only exist when the data carries them
  function syncOptionalFilters() {
    if ($('netWrap')) $('netWrap').hidden = !store.hasNet;
    if ($('srcWrap')) {
      $('srcWrap').hidden = !store.hasSrc;
      if (store.hasSrc && $('srcSel') && $('srcSel').options.length - 1 !== store.srcList.length) {
        var keep = $('srcSel').value;
        $('srcSel').innerHTML = '<option value="">كل الأماكن</option>' + store.srcList.map(function (v) {
          return '<option value="' + esc(v) + '">' + esc(srcLabel(v)) + '</option>';
        }).join('');
        if (keep) $('srcSel').value = keep;
      }
    }
  }

  function srcLabel(v) {
    var t = String(v || '').trim();
    if (/^both$/i.test(t)) return 'من الشيتين';
    if (/^old$|old|legacy|قديم/i.test(t)) return 'من الشيت القديم';
    if (/^new$|new|sheet|محمد|mohammed|mohamed/i.test(t)) return 'من شيت محمد';
    return t;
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
      if (store.govCounts) {
        Object.keys(store.govCounts).forEach(function (k) { if (gc[k] !== undefined) gc[k] = store.govCounts[k]; });
      } else {
        store.list.forEach(function (r) { if (gc[r.gov] !== undefined) gc[r.gov]++; });
      }
      Array.prototype.forEach.call($('govSel').options, function (o) {
        if (o.value && gc[o.value] !== undefined) o.textContent = o.value + ' (' + num(gc[o.value]) + ')';
      });
    }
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
    // with no filter running the numbers are the directory's own totals, so
    // they match the header even while the later shards are still arriving;
    // with a filter running they are counted over what the filter leaves
    var counts;
    if (!filtersActive() && store.counts) {
      counts = { all: store.total || store.loaded };
      Object.keys(store.counts).forEach(function (k) { counts[k] = store.counts[k]; });
    } else {
      counts = typeCounts();
      if (!filtersActive() && store.loaded < (store.total || 0)) counts.all = store.total;
    }
    var html = '<button class="chip" data-type="all" aria-pressed="' + (state.type === 'all') + '">' +
      '<span class="lbl">الكل</span> <span class="n">' + num(counts.all) + '</span></button>';
    TYPE_ORDER.forEach(function (t) {
      // a type with nothing in the directory gets no chip at all
      if (store.counts && !(store.counts[t] > 0)) return;
      var full = TYPE_LABEL[t], short = TYPE_LABEL_SHORT[t] || full;
      html += '<button class="chip" data-type="' + t + '" aria-pressed="' + (state.type === t) + '">' +
        '<span class="lbl">' + full + '</span><span class="lbl-s">' + short + '</span> <span class="n">' + num(counts[t] || 0) + '</span></button>';
    });
    $('typeChips').innerHTML = html;
  }

  function loadData() {
    fetch('data/manifest.json?dv=' + DATA_V, { cache: 'no-cache' })
      .then(function (r) { return r.json(); })
      .then(function (m) {
        store.total = m.total || 0;
        store.counts = m.counts || null;
        store.manifestAreas = m.areas || null;
        store.manifestAreaGov = m.areaGov || null;
        store.govCounts = m.govs || null;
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

  function fetchShard(file, attempt) {
    attempt = attempt || 0;
    var url = 'data/' + file + '?dv=' + DATA_V + (attempt ? '&r=' + attempt : '');
    return fetch(url, { cache: attempt ? 'no-store' : 'force-cache' })
      .then(function (r) {
        if (!r.ok) throw new Error('http ' + r.status);
        return r.json();
      })
      .then(function (arr) {
        if (Array.isArray(arr)) addRecords(arr);
        store.done++;
        afterShard();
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
    buildAreaIndex();
    validateCoords();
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
        else if (t.length >= 3 ? r._w.indexOf(' ' + t) > -1 : r._w.indexOf(' ' + t + ' ') > -1) { hit = true; break; }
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
      : '<div class="empty"><b>لسه مفيش محفوظين</b>دوس على القلب في أي كارت، وهتلاقيه هنا في أي وقت.</div>';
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
    var out = [];
    for (var i = 0; i < store.list.length; i++) {
      var r = store.list[i];
      if (state.type !== 'all' && r.type !== state.type) continue;
      if (state.gov && r.gov !== state.gov) continue;
      if (state.area && r.area !== state.area) continue;
      if (state.spec && r.specialty !== state.spec) continue;
      if (state.net && r.net !== state.net) continue;
      if (state.src && r.src !== state.src) continue;
      if (tokens.length && !matches(r, tokens)) continue;
      out.push(r);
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

  function distChip(r, d) {
    var approx = r.pos === 'approx';
    var label, cls = 'dist maps';
    if (r.pos === 'street') {
      // a street-name match is not a building: no metre-precise number here
      label = 'على الشارع'; cls += ' approx street';
    } else if (d !== null) {
      label = (approx ? '≈ ' : '') + km(d) + (approx ? ' · تقريبي' : '');
      if (approx) cls += ' approx';
    } else if (approx) {
      label = '≈ موقع تقريبي'; cls += ' approx';
    } else if (r.pos === 'none') {
      return '';   // no coordinate: the card shows the address in its place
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
      navigator.share({ title: r.name, text: text, url: url }).catch(function () {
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
    var approx = r.pos === 'approx';
    var meta = [];
    if (r.specialty && r.specialty !== TYPE_LABEL[r.type]) meta.push(esc(r.specialty));
    if (r.area) meta.push(esc(r.area));
    if (r.gov) meta.push(esc(r.gov));
    if (r.src) meta.push('<span class="srcbadge">' + esc(srcLabel(r.src)) + '</span>');
    var phone = firstDialable(r.phonesN);
    var distHTML = distChip(r, d);
    if (!distHTML) {
      distHTML = '<span class="distfb">' + (r.address ? esc(r.address) : 'العنوان مش متسجل') + '</span>';
    }
    var callHTML = phone
      ? '<a class="callbtn' + (opt.em ? ' em' : '') + '" href="' + phone.href + '"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6.6 3.5h3l1.5 4-2 1.4a11.5 11.5 0 0 0 5.5 5.5l1.4-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2Z"/></svg>' + (phone.kind === 'hotline' ? 'خط ساخن' : 'اتصال') + '</a>'
      : '<span class="callbtn ghost' + (opt.em ? ' em' : '') + '">مفيش رقم</span>';

    return '<article class="card">' +
      '<div class="top"><h3>' + esc(r.name) + '</h3>' +
        (r.net && r.net !== 'RN' ? '<span class="netbadge nb-' + r.net + '">' + r.net + '</span>' : '') +
        '<span class="badge t-' + r.type + '">' + TYPE_LABEL[r.type] + '</span>' + cardActions(r) + '</div>' +
      ratingHTML(r) +
      (meta.length ? '<div class="meta">' + meta.join('<span class="dot">·</span>') + '</div>' : '') +
      (r.address ? '<div class="addr">' + esc(r.address) + '</div>' : '') +
      '<div class="foot">' + distHTML + '<span class="spacer"></span>' + callHTML + '</div>' +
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
    $('suggestLbl').textContent = 'شكللك تقصد:';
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
    var slice = list.slice(0, state.limit);
    var html = slice.map(cardHTML).join('') ||
      '<div class="empty"><b>مفيش نتائج</b>جرّب اسم تاني، أو غيّر النوع أو المنطقة.</div>';
    $('results').innerHTML = html;
    $('resCount').innerHTML = store.loaded
      ? '<b>' + num(list.length) + '</b> نتيجة' + (store.done < store.shards ? ' · بنحمّل الباقي' : '')
      : 'بنحمّل الدليل…';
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

  // ---------- nearest ----------
  function setPos(lat, lng, label, approx) {
    state.pos = { lat: lat, lng: lng, label: label, approx: !!approx };
    showTemp();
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

  function renderNearTop(all) {
    var el = $('nearTop');
    if (!el) return;
    var top = (all || sortByDistance()).slice().sort(function (a, b) {
      if (Math.abs(a.d - b.d) > 200) return a.d - b.d;
      return (posRank(a.r) - posRank(b.r)) || (a.d - b.d);
    }).slice(0, 3);
    if (!top.length) { el.innerHTML = ''; el.hidden = true; return; }
    el.hidden = false;
    el.innerHTML = '<div class="nearTop-h">أقرب 3 ليك</div><div class="nearTop-row">' +
      top.map(function (x) {
        var r = x.r, approx = r.pos === 'approx';
        var ph = firstDialable(r.phonesN);
        return '<article class="mini">' +
          '<div class="mini-name">' + esc(r.name) + '</div>' +
          '<div class="mini-type">' + TYPE_LABEL[r.type] + '</div>' +
          '<div class="mini-dist' + (approx ? ' approx' : '') + '">' +
            (r.pos === 'street' ? 'على الشارع' : ((approx ? '≈ ' : '') + km(x.d) + (approx ? ' تقريبي' : ''))) + '</div>' +
          (ph ? '<a class="mini-call" href="' + ph.href + '" aria-label="اتصل">اتصال</a>' : '<span class="mini-call ghost">مفيش رقم</span>') +
          '</article>';
      }).join('') + '</div>';
  }

  function renderNear() {
    if (!state.pos) return;
    var all = sortByDistance();
    if (state.nearSortMode === 'az') {
      all.sort(function (a, b) { return a.r.name.localeCompare(b.r.name, 'ar'); });
    } else if (state.nearSortMode === 'phones') {
      all.sort(function (a, b) { return (b.r.phonesN.length - a.r.phonesN.length) || (a.d - b.d); });
    }
    var lim = state.nearLimit;
    var shown = all.slice(0, lim);
    var html = '<div class="groupnote">مرتب بالمسافة الحقيقية. العلامة ≈ معناها إن إحداثيات المكان على مستوى الحي مش الشارع، فالمسافة تقريبية.</div>';
    html += shown.map(function (x) { return cardHTML(x.r, { d: x.d }); }).join('');
    renderNearTop(sortByDistance());
    $('nearResults').innerHTML = html || '<div class="empty"><b>مفيش نتائج</b>جرّب نوع تاني.</div>';
    $('nearCount').innerHTML = '<b>' + num(all.length) + '</b> نتيجة قريبة';
    $('nearMore').hidden = all.length <= lim;
    var counts = { all: store.list.length };
    store.list.forEach(function (r) { counts[r.type] = (counts[r.type] || 0) + 1; });
    if (!$('nearChips').childNodes.length) {
      var nc = { all: 0 };
      store.list.forEach(function (r) { if (r.lat !== null) { nc.all++; nc[r.type] = (nc[r.type] || 0) + 1; } });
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

  function emergencyPool() {
    return store.list.filter(function (r) {
      return (r.type === 'hospital' || r.type === 'pharmacy') && r.lat !== null;
    });
  }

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
            if (Math.abs(a.d - b.d) > 200) return a.d - b.d;
            return (posRank(a.o) - posRank(b.o)) || (a.d - b.d);
          })
          .slice(0, 5);
      }
      var hosp = pick('hospital'), pharm = pick('pharmacy');
      function emList(arr, what) {
        if (!arr.length) return '<div class="empty"><b>مفيش نتايج</b>' + what + '</div>';
        return arr.map(function (x) { return cardHTML(x.o, { d: x.d, em: true }); }).join('');
      }
      $('emHosp').innerHTML = emList(hosp, 'مفيش مستشفيات محمّلة.') + allBtn('hospital', 'شوف كل المستشفيات القريبة');
      $('emPharm').innerHTML = emList(pharm, 'مفيش صيدليات محمّلة.') + allBtn('pharmacy', 'شوف كل الصيدليات القريبة');
      var exactH = hosp.filter(function (x) { return x.o.pos === 'exact'; }).length;
      if ($('emHospNote')) {
        $('emHospNote').textContent = exactH === hosp.length
          ? ''
          : 'من الخمسة دول ' + exactH + ' إحداثياتهم مبنى متأكد، والباقي على الشارع أو تقريبي.';
        $('emHospNote').hidden = exactH === hosp.length;
      }
      $('emHospCount').textContent = 'أقرب 5';
      $('emPharmCount').textContent = 'أقرب 5';
      // the two numbers on this screen must never be confused: 5 shown here,
      // the whole directory count is named next to it.
      if ($('emHospTotal')) {
        $('emHospTotal').textContent = 'أقرب 5 ليك من ' + num(typeTotal('hospital')) + ' مستشفى في الدليل';
      }
      if ($('emPharmTotal')) {
        $('emPharmTotal').textContent = 'أقرب 5 ليك من ' + num(typeTotal('pharmacy')) + ' صيدلية في الدليل';
      }
      $('emNeedLoc').hidden = true;
      $('emBody').hidden = false;
      $('emState').textContent = 'الأقرب لمكانك: ' + state.pos.label;
    })();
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
    if (v === 'near' && !state.pos) { /* wait for the button */ }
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

  // ---------- ask for the location once, on the first visit ----------
  function maybeAutoLocate() {
    var asked = null;
    try { asked = localStorage.getItem('qareeb-geo'); } catch (e) {}
    if (asked || state.pos || !navigator.geolocation) return;
    locate(function (err, lat, lng) {
      if (err) { try { localStorage.setItem('qareeb-geo', 'no'); } catch (e) {} return; }
      try { localStorage.setItem('qareeb-geo', 'yes'); } catch (e) {}
      state.sort = 'near';
      setPos(lat, lng, 'مكانك الحالي', false);
      renderSortChips();
      if (state.view === 'search') renderSearch();
      if (state.view === 'near') renderNear();
    });
  }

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
    $('govSel').addEventListener('change', function () { state.gov = this.value; state.limit = PAGE; renderSearch(); showTemp(); });
    $('specSel').addEventListener('change', function () { state.spec = this.value; state.limit = PAGE; renderSearch(); });
    if ($('netSel')) $('netSel').addEventListener('change', function () { state.net = this.value; state.limit = PAGE; renderSearch(); });
    if ($('srcSel')) $('srcSel').addEventListener('change', function () { state.src = this.value; state.limit = PAGE; renderSearch(); });
    $('moreBtn').addEventListener('click', function () { state.limit += PAGE; renderSearch(); });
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
    if ($('nearSortChips')) {
      $('nearSortChips').addEventListener('click', function (e) {
        var b = e.target.closest('.chip'); if (!b) return;
        state.nearSortMode = b.getAttribute('data-nsort');
        state.nearLimit = PAGE;
        renderNear();
      });
    }

    $('emLocate').addEventListener('click', emLocate);
    document.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-em-all]') : null;
      if (!b) return;
      showAllOfType(b.getAttribute('data-em-all'));
    });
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

    // card actions (cards are re-rendered as HTML, so delegate from the document)
    document.addEventListener('click', function (e) {
      var f = e.target.closest('.favbtn');
      if (f) {
        e.preventDefault();
        var rec = findByKey(f.getAttribute('data-k'));
        if (rec) toggleFav(rec);
        return;
      }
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
          locate(function (err, lat, lng) {
            if (!err) { state.sort = 'near'; setPos(lat, lng, 'مكانك الحالي', false); }
            renderSortChips(); renderSearch();
          });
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
    maybeAutoLocate();
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {});
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
