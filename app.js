/* ==========================================================================
   app.js — DividendLens AI
   Static, dependency-free. Renders the screener, the income/DRIP simulator
   and the Grok analyst, and keeps all visitor data in localStorage.
   ========================================================================== */
(function () {
  'use strict';

  var D = window.DividendData;
  var t = window.I18N.t;
  var lang = function () { return window.I18N.getLang(); };
  var isKo = function () { return lang() === 'ko'; };

  /* ---------------------------------------------------------------- utils */
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }
  function num(n, digits) {
    var d = digits == null ? 0 : digits;
    return new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }).format(isFinite(n) ? n : 0);
  }
  function money(n, digits) { return '$' + num(n, digits == null ? 0 : digits); }
  function money2(n) { return '$' + num(n, 2); }
  function signMoney(n) { return (n >= 0 ? '$' : '−$') + num(Math.abs(n), 0); }
  function pct(n, digits) { return (isFinite(n) ? n.toFixed(digits == null ? 2 : digits) : '0') + '%'; }
  function compact(n) {
    var a = Math.abs(n);
    if (a >= 1e9) return '$' + (n / 1e9).toFixed(1) + 'B';
    if (a >= 1e6) return '$' + (n / 1e6).toFixed(2) + 'M';
    if (a >= 1e4) return '$' + Math.round(n / 1e3) + 'k';
    if (a >= 1e3) return '$' + (n / 1e3).toFixed(1) + 'k';
    return '$' + Math.round(n);
  }
  function badgeText(ticker) {
    var t = String(ticker || '').replace('.KS', '');
    if (/^\d/.test(t)) return 'KR';
    return t.slice(0, 2);
  }
  function typeLabel(type) {
    var map = {
      ETF: isKo() ? 'ETF' : 'ETF',
      REIT: isKo() ? '리츠' : 'REIT',
      BDC: 'BDC',
      EQ: isKo() ? '주식' : 'Equity'
    };
    return map[type] || type;
  }
  function freqLabel(s) {
    var f = D.FREQ[s.freq] || D.FREQ.quarterly;
    return isKo() ? f.ko : f.en;
  }
  function dateShort(iso) {
    if (!iso) return '—';
    var d = new Date(iso + 'T00:00:00');
    if (isNaN(d.getTime())) return iso;
    return new Intl.DateTimeFormat(isKo() ? 'ko-KR' : 'en-US', { month: 'short', day: 'numeric', year: 'numeric' }).format(d);
  }
  function nextExDate(s) {
    if (!s.exDate) return null;
    var base = new Date(s.exDate + 'T00:00:00');
    if (isNaN(base.getTime())) return null;
    var today = new Date();
    today.setHours(0, 0, 0, 0);
    if (base >= today) return base;
    var d = new Date(today.getFullYear(), base.getMonth(), base.getDate());
    if (d < today) d = new Date(today.getFullYear() + 1, base.getMonth(), base.getDate());
    return d;
  }
  function nextExISO(s) {
    var d = nextExDate(s);
    if (!d) return '';
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function monthName(m) {
    var d = new Date(2026, m - 1, 1);
    return new Intl.DateTimeFormat(isKo() ? 'ko-KR' : 'en-US', { month: 'short' }).format(d);
  }
  function monthShort(m) {
    var d = new Date(2026, m - 1, 1);
    return new Intl.DateTimeFormat(isKo() ? 'ko-KR' : 'en-US', { month: 'narrow' }).format(d);
  }
  function priceText(s) {
    if (s.currency === 'KRW') return '₩' + new Intl.NumberFormat('ko-KR').format(Math.round(s.price));
    return money2(s.price);
  }
  function gradeOf(s) { return D.safetyGrade(D.safetyScore(s)); }
  function safetyColor(score) {
    if (score >= 85) return 'var(--accent)';
    if (score >= 75) return '#7ee0b0';
    if (score >= 62) return 'var(--warn)';
    if (score >= 48) return '#f2994a';
    return 'var(--danger)';
  }

  var PALETTE = ['#3ddc97', '#f3c96b', '#7fb6ff', '#c084fc', '#fb923c', '#f472b6', '#5eead4', '#a3e635', '#93c5fd', '#fda4af'];

  /* ---------------------------------------------------------------- state */
  var LS = {
    theme: 'dlx.theme', lang: 'dlx.lang', key: 'dlx.key', model: 'dlx.model',
    watch: 'dlx.watch', holdings: 'dlx.holdings', custom: 'dlx.custom',
    tax: 'dlx.tax', priceGrowth: 'dlx.pg', divGrowth: 'dlx.dg', drip: 'dlx.drip',
    mode: 'dlx.mode'
  };

  function readJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      return JSON.parse(raw);
    } catch (e) { return fallback; }
  }
  function readRaw(key, fallback) {
    try { var v = localStorage.getItem(key); return v == null ? fallback : v; } catch (e) { return fallback; }
  }
  function write(key, value) {
    try {
      if (value === null || value === undefined) localStorage.removeItem(key);
      else localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value));
    } catch (e) { /* storage can be unavailable; the app still works for this session */ }
  }

  var state = {
    view: 'overview',
    theme: readRaw(LS.theme, 'dark'),
    language: readRaw(LS.lang, 'en'),
    apiKey: readRaw(LS.key, ''),
    model: readRaw(LS.model, 'grok-3'),
    watchlist: readJSON(LS.watch, D.DEFAULT_WATCHLIST.slice()),
    holdings: readJSON(LS.holdings, D.DEFAULT_HOLDINGS.map(function (h) { return { ticker: h.ticker, shares: h.shares }; })),
    custom: readJSON(LS.custom, []),
    inputMode: readRaw(LS.mode, 'shares'),
    tax: parseFloat(readRaw(LS.tax, String(D.DEFAULT_TAX))),
    priceGrowth: parseFloat(readRaw(LS.priceGrowth, '5')),
    divGrowth: parseFloat(readRaw(LS.divGrowth, '7')),
    drip: readRaw(LS.drip, '1') === '1',
    sort: { key: 'yield', dir: -1 },
    query: '',
    sector: 'all',
    watchOnly: false,
    compare: [],
    scope: 'single',
    analystTicker: 'SCHD',
    report: { md: '', mode: 'demo', streaming: false, title: '', sub: '', time: '', error: null },
    lastFocus: null
  };

  if (isNaN(state.tax)) state.tax = D.DEFAULT_TAX;
  if (isNaN(state.priceGrowth)) state.priceGrowth = 5;
  if (isNaN(state.divGrowth)) state.divGrowth = 7;

  function persist() {
    write(LS.theme, state.theme);
    write(LS.lang, state.language);
    write(LS.key, state.apiKey || null);
    write(LS.model, state.model);
    write(LS.watch, state.watchlist);
    write(LS.holdings, state.holdings);
    write(LS.custom, state.custom);
    write(LS.mode, state.inputMode);
    write(LS.tax, String(state.tax));
    write(LS.priceGrowth, String(state.priceGrowth));
    write(LS.divGrowth, String(state.divGrowth));
    write(LS.drip, state.drip ? '1' : '0');
  }

  function allStocks() { return D.STOCKS.concat(state.custom); }
  function byTicker(ticker) {
    var list = allStocks();
    for (var i = 0; i < list.length; i++) if (list[i].ticker === ticker) return list[i];
    return null;
  }
  function sharesOf(ticker) {
    var h = state.holdings.filter(function (x) { return x.ticker === ticker; })[0];
    return h ? h.shares : 0;
  }
  function isWatched(ticker) { return state.watchlist.indexOf(ticker) !== -1; }
  function isHeld(ticker) { return state.holdings.some(function (h) { return h.ticker === ticker; }); }

  /* ------------------------------------------------------------ portfolio */
  function holdingsDetailed() {
    return state.holdings.map(function (h) {
      var s = byTicker(h.ticker);
      if (!s) return null;
      var px = D.priceUSD(s);
      var value = h.shares * px;
      var gross = h.shares * D.annualDPSUSD(s);
      return { s: s, shares: h.shares, price: px, value: value, gross: gross, net: gross * (1 - state.tax / 100), pmonths: D.monthsFor(s) };
    }).filter(Boolean);
  }

  function portfolioStats() {
    var rows = holdingsDetailed();
    var value = rows.reduce(function (a, r) { return a + r.value; }, 0);
    var gross = rows.reduce(function (a, r) { return a + r.gross; }, 0);
    var net = gross * (1 - state.tax / 100);
    var score = value ? rows.reduce(function (a, r) { return a + D.safetyScore(r.s) * r.value; }, 0) / value : 0;
    var months = [];
    for (var m = 0; m < 12; m++) months.push({ m: m + 1, total: 0, parts: [] });
    rows.forEach(function (r, idx) {
      var per = r.gross / r.pmonths.length;
      r.pmonths.forEach(function (m) {
        months[m - 1].total += per;
        months[m - 1].parts.push({ ticker: r.s.ticker, amount: per, color: PALETTE[idx % PALETTE.length] });
      });
    });
    var covered = months.filter(function (x) { return x.total > 0; }).length;
    var top = rows.slice().sort(function (a, b) { return b.value - a.value; })[0] || null;
    var weakest = rows.slice().sort(function (a, b) { return D.safetyScore(a.s) - D.safetyScore(b.s); })[0] || null;
    var sectors = {};
    rows.forEach(function (r) { sectors[r.s.sector] = (sectors[r.s.sector] || 0) + r.value; });
    var sectorList = Object.keys(sectors).map(function (k) { return { key: k, value: sectors[k], pct: value ? sectors[k] / value * 100 : 0 }; }).sort(function (a, b) { return b.value - a.value; });
    return {
      rows: rows, value: value, gross: gross, net: net, yieldPct: value ? gross / value * 100 : 0,
      score: score, months: months, covered: covered, top: top, weakest: weakest, sectors: sectorList,
      topWeight: top && value ? top.value / value * 100 : 0,
      monthlyNet: net / 12
    };
  }

  function projection(years) {
    years = years || 10;
    var lots = holdingsDetailed().map(function (r) {
      return { s: r.s, shares: r.shares, price: r.price, dps: D.annualDPSUSD(r.s) };
    });
    var rows = [];
    var cumulative = 0;
    for (var y = 1; y <= years; y++) {
      var gross = lots.reduce(function (a, l) { return a + l.shares * l.dps; }, 0);
      var net = gross * (1 - state.tax / 100);
      cumulative += net;
      if (state.drip) {
        lots.forEach(function (l) {
          if (l.price > 0) l.shares += (l.shares * l.dps * (1 - state.tax / 100)) / l.price;
        });
      }
      var value = lots.reduce(function (a, l) { return a + l.shares * l.price; }, 0);
      rows.push({ year: y, gross: gross, net: net, cumulative: cumulative, value: value });
      lots.forEach(function (l) {
        l.price *= 1 + state.priceGrowth / 100;
        l.dps *= 1 + state.divGrowth / 100;
      });
    }
    return rows;
  }

  /* --------------------------------------------------------------- charts */
  function niceMax(v) {
    if (!isFinite(v) || v <= 0) return 10;
    var exp = Math.pow(10, Math.floor(Math.log10(v)));
    var f = v / exp;
    var m = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
    return m * exp;
  }

  function mountTip(container, data) {
    var tip = document.createElement('div');
    tip.className = 'chart-tip';
    container.appendChild(tip);
    container._tip = tip;
    container._tipData = data;
    container.addEventListener('mousemove', function (e) {
      var target = e.target.closest ? e.target.closest('[data-i]') : null;
      if (!target) { tip.classList.remove('is-on'); return; }
      var i = parseInt(target.getAttribute('data-i'), 10);
      var d = container._tipData[i];
      if (!d) return;
      tip.innerHTML = d;
      var box = container.getBoundingClientRect();
      var x = e.clientX - box.left;
      var y = e.clientY - box.top;
      tip.style.left = clamp(x, 70, box.width - 70) + 'px';
      tip.style.top = Math.max(8, y - 14) + 'px';
      tip.classList.add('is-on');
    });
    container.addEventListener('mouseleave', function () { tip.classList.remove('is-on'); });
  }

  function axisMoney(v) {
    if (v >= 1000) return '$' + (v / 1000 >= 10 ? Math.round(v / 1000) : (v / 1000).toFixed(1)) + 'k';
    return '$' + Math.round(v);
  }

  /**
   * Stacked monthly cash-flow chart.
   * series: { labels, totals, parts } where parts[m] = [{ticker, amount, color}]
   */
  function monthlyChartSVG(stats, opts) {
    opts = opts || {};
    var width = opts.width || 760;
    var height = opts.height || 260;
    var compact = !!opts.compact || width < 500;
    var pad = { l: compact ? 34 : 46, r: 8, t: 14, b: compact ? 24 : 30 };
    var plotW = width - pad.l - pad.r;
    var plotH = height - pad.t - pad.b;
    var maxTotal = Math.max.apply(null, stats.months.map(function (m) { return m.total; }));
    var yMax = niceMax(maxTotal * 1.12);
    var step = plotW / 12;
    var barW = step * 0.56;
    var svg = [];
    svg.push('<svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + esc(isKo() ? '월별 배당 현금흐름' : 'Monthly dividend cash flow') + '">');
    svg.push('<defs><linearGradient id="barGrade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3ddc97" stop-opacity=".95"/><stop offset="1" stop-color="#3ddc97" stop-opacity=".55"/></linearGradient></defs>');
    for (var g = 0; g <= 4; g++) {
      var yv = yMax * g / 4;
      var y = pad.t + plotH - (g / 4) * plotH;
      svg.push('<line class="chart-grid-line" x1="' + pad.l + '" y1="' + y + '" x2="' + (width - pad.r) + '" y2="' + y + '"/>');
      svg.push('<text class="chart-axis" x="' + (pad.l - 6) + '" y="' + (y + 3.5) + '" text-anchor="end">' + axisMoney(yv) + '</text>');
    }
    stats.months.forEach(function (m, i) {
      var x = pad.l + i * step + (step - barW) / 2;
      svg.push('<g data-i="' + i + '">');
      svg.push('<rect x="' + (pad.l + i * step) + '" y="' + pad.t + '" width="' + step + '" height="' + plotH + '" fill="transparent"/>');
      var yCursor = pad.t + plotH;
      m.parts.forEach(function (p, pi) {
        var h = yMax ? (p.amount / yMax) * plotH : 0;
        if (h <= 0) return;
        yCursor -= h;
        svg.push('<rect class="chart-bar bar-anim" style="animation-delay:' + (i * 18 + pi * 12) + 'ms" x="' + x + '" y="' + yCursor + '" width="' + barW + '" height="' + Math.max(1, h) + '" rx="2" fill="' + p.color + '"/>');
      });
      if (m.total <= 0) svg.push('<rect x="' + x + '" y="' + (pad.t + plotH - 2) + '" width="' + barW + '" height="2" rx="1" fill="var(--panel-3)"/>');
      if (!compact || i % 2 === 0) {
        svg.push('<text class="chart-axis' + (opts.small ? ' small' : '') + '" x="' + (pad.l + i * step + step / 2) + '" y="' + (height - (compact ? 6 : 10)) + '" text-anchor="middle">' + (compact ? monthName(m.m).slice(0, 3) : monthName(m.m).slice(0, 3)) + '</text>');
      }
      svg.push('</g>');
    });
    svg.push('</svg>');
    return svg.join('');
  }

  function renderMonthly(container, stats, opts) {
    if (!container) return;
    if (!stats.rows.length) {
      container.innerHTML = '<div class="chart-empty">' + esc(t('sim.empty')) + '</div>';
      return;
    }
    opts = opts || {};
    var cw = container.clientWidth || 760;
    var narrow = cw < 520;
    var vw = narrow ? 380 : 760;
    var vh = narrow ? 210 : (opts.height || 260);
    container.innerHTML = monthlyChartSVG(stats, { width: vw, height: vh, compact: narrow, small: opts.small });
    var tips = stats.months.map(function (m) {
      var lines = m.parts.map(function (p) {
        return '<span>' + esc(p.ticker) + ' · ' + money2(p.amount) + '</span>';
      }).join('<br>');
      return '<b>' + esc(monthName(m.m)) + ' · ' + money2(m.total) + '</b>' + (lines ? '<br>' + lines : '');
    });
    mountTip(container, tips);
  }

  function dripChartSVG(rows, opts) {
    opts = opts || {};
    var width = opts.width || 760;
    var height = opts.height || 270;
    var pad = { l: width < 500 ? 40 : 50, r: width < 500 ? 40 : 56, t: 16, b: 30 };
    var plotW = width - pad.l - pad.r, plotH = height - pad.t - pad.b;
    var maxNet = niceMax(Math.max.apply(null, rows.map(function (r) { return r.net; })) * 1.25);
    var maxVal = niceMax(Math.max.apply(null, rows.map(function (r) { return r.value; })) * 1.15);
    var step = plotW / rows.length;
    var barW = step * 0.44;
    var svg = [];
    svg.push('<svg viewBox="0 0 ' + width + ' ' + height + '" role="img" aria-label="' + esc(isKo() ? '10년 배당 재투자 전망' : 'Ten-year DRIP projection') + '">');
    svg.push('<defs><linearGradient id="valueFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3c96b" stop-opacity=".22"/><stop offset="1" stop-color="#f3c96b" stop-opacity="0"/></linearGradient></defs>');
    for (var g = 0; g <= 4; g++) {
      var y = pad.t + plotH - (g / 4) * plotH;
      svg.push('<line class="chart-grid-line" x1="' + pad.l + '" y1="' + y + '" x2="' + (width - pad.r) + '" y2="' + y + '"/>');
      svg.push('<text class="chart-axis" x="' + (pad.l - 8) + '" y="' + (y + 3.5) + '" text-anchor="end">' + compact(maxNet * g / 4) + '</text>');
      svg.push('<text class="chart-axis" x="' + (width - pad.r + 8) + '" y="' + (y + 3.5) + '" text-anchor="start">' + compact(maxVal * g / 4) + '</text>');
    }
    var pts = [];
    rows.forEach(function (r, i) {
      var x = pad.l + i * step;
      var bh = maxNet ? (r.net / maxNet) * plotH : 0;
      var by = pad.t + plotH - bh;
      svg.push('<g data-i="' + i + '">');
      svg.push('<rect x="' + x + '" y="' + pad.t + '" width="' + step + '" height="' + plotH + '" fill="transparent"/>');
      svg.push('<rect class="chart-bar bar-anim" style="animation-delay:' + (i * 28) + 'ms" x="' + (x + (step - barW) / 2) + '" y="' + by + '" width="' + barW + '" height="' + Math.max(1, bh) + '" rx="2" fill="#3ddc97" fill-opacity=".82"/>');
      svg.push('<text class="chart-axis" x="' + (x + step / 2) + '" y="' + (height - 10) + '" text-anchor="middle">' + (isKo() ? r.year + '년' : 'Y' + r.year) + '</text>');
      svg.push('</g>');
      var py = pad.t + plotH - (maxVal ? (r.value / maxVal) * plotH : 0);
      pts.push({ x: x + step / 2, y: py });
    });
    var line = pts.map(function (p, i) { return (i ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1); }).join(' ');
    var area = line + ' L' + pts[pts.length - 1].x.toFixed(1) + ' ' + (pad.t + plotH) + ' L' + pts[0].x.toFixed(1) + ' ' + (pad.t + plotH) + ' Z';
    svg.push('<path class="chart-area" d="' + area + '"/>');
    svg.push('<path class="chart-line" d="' + line + '"/>');
    pts.forEach(function (p, i) {
      svg.push('<g data-i="' + i + '"><circle class="chart-dot" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3.2"/><circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="12" fill="transparent"/></g>');
    });
    svg.push('</svg>');
    return svg.join('');
  }

  /* ------------------------------------------------------------- i18n DOM */
  function applyI18n() {
    $$('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    $$('[data-i18n-html]').forEach(function (el) { el.innerHTML = t(el.getAttribute('data-i18n-html')); });
    $$('[data-i18n-placeholder]').forEach(function (el) { el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder'))); });
    $$('[data-i18n-aria]').forEach(function (el) { el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria'))); });
    $('#langLabel').textContent = isKo() ? 'English' : '한국어';
    $('#langBtn').title = t('top.langTitle');
    document.documentElement.lang = lang();
  }

  /* ------------------------------------------------------------- overview */
  function renderOverview() {
    var stats = portfolioStats();
    var hero = $('#heroCard');
    var peak = 0;
    stats.months.forEach(function (m) { peak = Math.max(peak, m.total); });
    var bars = stats.months.map(function (m) {
      var h = peak ? Math.max(3, (m.total / peak) * 100) : 3;
      return '<i class="hb' + (m.total === peak && peak > 0 ? ' peak' : '') + '" style="height:' + h + '%" title="' + esc(monthName(m.m)) + ' · ' + money2(m.total * (1 - state.tax / 100)) + '"></i>';
    }).join('');
    var monthLabels = stats.months.map(function (m) { return '<span>' + monthShort(m.m) + '</span>'; }).join('');
    hero.innerHTML =
      '<div class="hero-card-head"><span class="hero-card-label">' + esc(t('overview.tile.monthly')) + '</span><span class="hero-live"><i></i>' + esc(t('common.sample')) + '</span></div>' +
      '<div class="hero-amount"><span class="big">' + money2(stats.monthlyNet) + '</span><span class="unit">' + esc(t('common.perMonth')) + '</span></div>' +
      '<p class="hero-amount-sub">' + esc(t('sim.net')) + ' ' + money(stats.net) + ' ' + esc(t('common.perYear')) + ' · <b>' + pct(stats.yieldPct) + '</b> ' + esc(isKo() ? '수익률' : 'yield') + '</p>' +
      '<div class="hero-bars" role="img" aria-label="' + esc(isKo() ? '월별 세후 배당' : 'Monthly after-tax dividends') + '">' + bars + '</div>' +
      '<div class="hero-months">' + monthLabels + '</div>' +
      '<div class="hero-foot"><span>' + stats.rows.length + ' ' + esc(isKo() ? '종목' : 'holdings') + '</span><span>' + esc(isKo() ? '세율' : 'tax') + ' <b>' + pct(state.tax, 1) + '</b></span><span>' + esc(isKo() ? '안전성' : 'safety') + ' <b>' + Math.round(stats.score) + '</b></span></div>';

    var tiles = [
      { label: t('overview.tile.income'), value: money(stats.gross), unit: t('common.perYear'), sub: t('overview.tile.incomeSub'), icon: 'i-bolt' },
      { label: t('overview.tile.monthly'), value: money2(stats.monthlyNet), unit: t('common.perMonth'), sub: t('overview.tile.monthlySub', { tax: pct(state.tax, 1).replace('%', '') }), icon: 'i-arrow', accent: true },
      { label: t('overview.tile.yield'), value: pct(stats.yieldPct), unit: '', sub: t('overview.tile.yieldSub'), icon: 'i-search', gold: true },
      { label: t('overview.tile.safety'), value: String(Math.round(stats.score)), unit: '/ 100', sub: t('overview.tile.safetySub'), icon: 'i-spark' }
    ];
    $('#statRow').innerHTML = tiles.map(function (x) {
      return '<div class="stat' + (x.accent ? ' accent' : '') + (x.gold ? ' gold' : '') + '">' +
        '<span class="stat-label"><svg class="icon"><use href="#' + x.icon + '"/></svg>' + esc(x.label) + '</span>' +
        '<div class="stat-value">' + esc(x.value) + (x.unit ? '<span class="unit">' + esc(x.unit) + '</span>' : '') + '</div>' +
        '<div class="stat-sub">' + esc(x.sub) + '</div></div>';
    }).join('');

    renderWatchlist();

    var refDate = new Date(D.DATA_AS_OF + 'T00:00:00');
    var upcoming = allStocks().filter(function (s) { return s.exDate; })
      .map(function (s) { return { s: s, d: nextExDate(s) }; })
      .filter(function (x) { return x.d && x.d >= refDate; })
      .sort(function (a, b) { return a.d - b.d; }).slice(0, 5);
    $('#upcomingList').innerHTML = upcoming.length ? upcoming.map(function (x) {
      var perYear = D.annualDPS(x.s);
      var per = perYear / (D.FREQ[x.s.freq] || D.FREQ.quarterly).perYear;
      var dd = x.d.getDate();
      var mm = new Intl.DateTimeFormat('en-US', { month: 'short' }).format(x.d).toUpperCase();
      return '<div class="upcoming-row" data-ticker="' + esc(x.s.ticker) + '">' +
        '<span class="date-chip"><b>' + dd + '</b><span>' + mm + '</span></span>' +
        '<span><span class="up-ticker">' + esc(x.s.ticker) + '</span><span class="up-name">' + esc(isKo() ? x.s.nameKo : x.s.name) + '</span></span>' +
        '<span class="up-amt">' + priceText({ price: per, currency: x.s.currency }) + '<small>' + esc(freqLabel(x.s)) + '</small></span>' +
        '</div>';
    }).join('') : '<p class="table-empty">' + esc(t('common.none')) + '</p>';

    renderMonthly($('#overviewChart'), stats, { height: 210, small: true });
    $('#dataNote').textContent = t('screener.note', { date: D.DATA_AS_OF });
  }

  function renderWatchlist() {
    var list = state.watchlist.map(byTicker).filter(Boolean);
    var el = $('#watchList');
    if (!list.length) {
      el.innerHTML = '<p class="table-empty">' + esc(t('overview.watchlistEmpty')) + '</p>';
      return;
    }
    el.innerHTML = list.map(function (s) {
      var score = D.safetyScore(s);
      return '<div class="watch-row" data-ticker="' + esc(s.ticker) + '">' +
        '<span class="avatar">' + esc(badgeText(s.ticker)) + '</span>' +
        '<span class="watch-name"><strong>' + esc(s.ticker) + '</strong><span>' + esc(isKo() ? s.nameKo : s.name) + '</span></span>' +
        '<span class="watch-yield">' + pct(s.yield) + '<small>' + esc(isKo() ? '수익률' : 'yield') + '</small></span>' +
        safetyPill(score) +
        '<button class="star-btn is-on" type="button" data-star="' + esc(s.ticker) + '" title="' + esc(t('screener.watchTitle')) + '" aria-label="' + esc(t('screener.watchTitle')) + '"><svg class="icon"><use href="#i-star"/></svg></button>' +
        '</div>';
    }).join('');
  }

  function safetyPill(score) {
    var grade = D.safetyGrade(score);
    return '<span class="safety-pill" data-grade="' + grade + '" style="--sc:' + safetyColor(score) + '"><i></i><b>' + score + '</b><span class="grade">' + esc(window.I18N.gradeLabel(grade)) + '</span></span>';
  }

  /* ------------------------------------------------------------- screener */
  function filteredStocks() {
    var q = state.query.trim().toLowerCase();
    var list = allStocks().filter(function (s) {
      if (state.sector !== 'all' && s.sector !== state.sector) return false;
      if (state.watchOnly && !isWatched(s.ticker)) return false;
      if (!q) return true;
      return (s.ticker + ' ' + s.name + ' ' + s.nameKo).toLowerCase().indexOf(q) !== -1;
    });
    var key = state.sort.key;
    var dir = state.sort.dir;
    list.sort(function (a, b) {
      var av = a[key], bv = b[key];
      if (key === 'safety') { av = D.safetyScore(a); bv = D.safetyScore(b); }
      if (key === 'exDate') { av = nextExISO(a) || '9999'; bv = nextExISO(b) || '9999'; }
      if (av == null) av = dir > 0 ? Infinity : -Infinity;
      if (bv == null) bv = dir > 0 ? Infinity : -Infinity;
      if (typeof av === 'string') return av.localeCompare(bv) * dir;
      return (av - bv) * dir;
    });
    return list;
  }

  function renderScreener() {
    var list = filteredStocks();
    var body = $('#screenerBody');
    body.innerHTML = list.map(function (s) {
      var score = D.safetyScore(s);
      var sec = D.sectorOf(s.sector);
      var checked = state.compare.indexOf(s.ticker) !== -1;
      return '<tr data-ticker="' + esc(s.ticker) + '" class="' + (checked ? 'is-selected' : '') + '">' +
        '<td class="col-check-cell"><input class="check-box" type="checkbox" data-compare="' + esc(s.ticker) + '" ' + (checked ? 'checked' : '') + ' aria-label="' + esc(t('screener.compareTitle')) + ' ' + esc(s.ticker) + '"></td>' +
        '<td class="col-star-cell"><button class="star-btn' + (isWatched(s.ticker) ? ' is-on' : '') + '" type="button" data-star="' + esc(s.ticker) + '" aria-label="' + esc(t('screener.watchTitle')) + '" title="' + esc(t('screener.watchTitle')) + '"><svg class="icon"><use href="#i-star"/></svg></button></td>' +
        '<td class="cell-ticker-cell"><div class="cell-ticker"><span class="avatar">' + esc(badgeText(s.ticker)) + '</span><span><strong>' + esc(s.ticker) + (s.estimated ? '<span class="tick-star">' + esc(t('common.est')) + '</span>' : '') + '</strong><span>' + esc(isKo() ? s.nameKo : s.name) + '</span></span></div></td>' +
        '<td class="num cell-price-cell" data-label="' + esc(t('screener.col.price')) + '"><span class="cell-price">' + priceText(s) + '</span></td>' +
        '<td class="num cell-yield-cell" data-label="' + esc(t('screener.col.yield')) + '"><span class="cell-yield' + (s.yield < 2 ? ' low' : '') + '">' + pct(s.yield) + '</span></td>' +
        '<td class="num cell-dgr-cell" data-label="' + esc(t('screener.col.dgr')) + '"><span class="cell-muted">' + pct(s.dgr5, 1) + '</span></td>' +
        '<td class="num cell-payout-cell" data-label="' + esc(t('screener.col.payout')) + '"><span class="cell-muted">' + (s.payout == null ? '—' : pct(s.payout, 0)) + '</span></td>' +
        '<td class="cell-freq-cell" data-label="' + esc(t('screener.col.freq')) + '"><span class="freq-chip">' + esc(freqLabel(s)) + '</span></td>' +
        '<td class="cell-ex-cell" data-label="' + esc(t('screener.col.ex')) + '"><span class="cell-muted">' + esc(s.exDate ? dateShort(nextExISO(s)) : '—') + '</span></td>' +
        '<td class="cell-sector-cell" data-label="' + esc(t('screener.col.sector')) + '"><span class="sector-chip" style="--c:' + sec.color + '"><i></i>' + esc(isKo() ? sec.ko : sec.en) + '</span></td>' +
        '<td class="num cell-safety-cell" data-label="' + esc(t('screener.col.safety')) + '">' + safetyPill(score) + '</td>' +
        '</tr>';
    }).join('');
    $('#screenerEmpty').hidden = list.length > 0;
    $('#screenerCount').textContent = t('screener.count', { n: list.length, total: allStocks().length });
    $('#screenerNote').textContent = t('screener.note', { date: D.DATA_AS_OF });
    $$('.sortable').forEach(function (th) {
      var arrow = th.querySelector('.sort-arrow');
      if (th.getAttribute('data-sort') === state.sort.key) arrow.textContent = state.sort.dir > 0 ? '↑' : '↓';
      else arrow.textContent = '';
    });
    renderCompareBar();
  }

  function renderSectorFilter() {
    var sel = $('#sectorFilter');
    var keys = [];
    allStocks().forEach(function (s) { if (keys.indexOf(s.sector) === -1) keys.push(s.sector); });
    var opts = ['<option value="all">' + esc(t('screener.allSectors')) + '</option>'];
    keys.forEach(function (k) {
      var sec = D.sectorOf(k);
      opts.push('<option value="' + k + '">' + esc(isKo() ? sec.ko : sec.en) + '</option>');
    });
    sel.innerHTML = opts.join('');
    sel.value = keys.indexOf(state.sector) !== -1 ? state.sector : 'all';
    if (sel.value === 'all') state.sector = 'all';
  }

  function renderCompareBar() {
    var bar = $('#compareBar');
    var list = state.compare.map(byTicker).filter(Boolean);
    if (!list.length) { bar.hidden = true; $('#compareChips').innerHTML = ''; return; }
    bar.hidden = false;
    $('#compareChips').innerHTML = list.map(function (s) {
      return '<span class="compare-chip">' + esc(s.ticker) + '<button type="button" data-uncompare="' + esc(s.ticker) + '" aria-label="Remove"><svg class="icon"><use href="#i-close"/></svg></button></span>';
    }).join('');
  }

  function toggleCompare(ticker, forced) {
    var i = state.compare.indexOf(ticker);
    var want = typeof forced === 'boolean' ? forced : i === -1;
    if (want && i === -1) {
      if (state.compare.length >= 4) { toast(t('toast.maxCompare')); return; }
      state.compare.push(ticker);
    } else if (!want && i !== -1) {
      state.compare.splice(i, 1);
    }
    renderScreener();
  }

  /* --------------------------------------------------------------- drawer */
  function openDrawer(title, html) {
    state.lastFocus = document.activeElement;
    $('#drawerTitle').textContent = title;
    $('#drawerBody').innerHTML = html;
    $('#backdrop').hidden = false;
    $('#drawer').hidden = false;
    document.body.style.overflow = 'hidden';
    $('#drawerClose').focus();
  }
  function closeDrawer() {
    $('#drawer').hidden = true;
    $('#backdrop').hidden = true;
    document.body.style.overflow = '';
    if (state.lastFocus && state.lastFocus.focus) state.lastFocus.focus();
  }

  function openDetail(ticker) {
    var s = byTicker(ticker);
    if (!s) return;
    var score = D.safetyScore(s);
    var grade = D.safetyGrade(score);
    var parts = D.safetyParts(s);
    var dps = D.annualDPS(s);
    var circumference = 2 * Math.PI * 26;
    var dash = circumference * score / 100;
    var months = D.monthsFor(s);
    var dpsHistory = [];
    for (var i = 4; i >= 0; i--) dpsHistory.push(dps / Math.pow(1 + s.dgr5 / 100, i));
    var maxDps = Math.max.apply(null, dpsHistory);
    var factorKeys = [['payout', 'detail.factor.payout'], ['coverage', 'detail.factor.coverage'], ['growth', 'detail.factor.growth'], ['longevity', 'detail.factor.longevity'], ['leverage', 'detail.factor.leverage']];

    var html =
      (s.estimated ? '<div class="est-banner"><svg class="icon"><use href="#i-info"/></svg><span>' + esc(t('detail.estimated')) + '</span></div>' : '') +
      '<div class="detail-top"><span class="avatar">' + esc(badgeText(s.ticker)) + '</span>' +
      '<div class="detail-id"><h3>' + esc(s.ticker) + '</h3><p>' + esc(isKo() ? s.nameKo : s.name) + ' · ' + esc(isKo() ? D.sectorOf(s.sector).ko : D.sectorOf(s.sector).en) + ' · ' + typeLabel(s.type) + '</p>' +
      '<div class="detail-tags">' + (s.tags || []).slice(0, 3).map(function (tag) { return '<span class="tag">' + esc(tag) + '</span>'; }).join('') + '</div></div>' +
      '<div class="detail-price"><b>' + priceText(s) + '</b><span>' + esc(t('common.sample')) + '</span></div></div>' +
      '<div class="detail-kpis">' +
      '<div class="kpi"><span>' + esc(t('detail.yield')) + '</span><b class="accent">' + pct(s.yield) + '</b></div>' +
      '<div class="kpi"><span>' + esc(t('detail.dps')) + '</span><b>' + (s.currency === 'KRW' ? '₩' + num(Math.round(dps)) : money2(dps)) + '</b></div>' +
      '<div class="kpi"><span>' + esc(t('detail.payout')) + '</span><b>' + (s.payout == null ? '—' : pct(s.payout, 0)) + '</b></div>' +
      '</div>' +
      '<div class="score-hero"><span class="score-ring"><svg viewBox="0 0 68 68"><circle class="track" cx="34" cy="34" r="26"/><circle class="value" cx="34" cy="34" r="26" stroke="' + safetyColor(score) + '" stroke-dasharray="' + dash.toFixed(1) + ' ' + circumference.toFixed(1) + '"/></svg><b>' + score + '</b></span>' +
      '<span class="score-text"><strong>' + esc(t('detail.score')) + ' · ' + esc(window.I18N.gradeLabel(grade)) + '</strong><span>' + esc(t('detail.safetySub')) + '</span></span></div>' +
      '<div class="detail-section"><h4>' + esc(t('detail.safety')) + '</h4><div class="factors">' +
      factorKeys.map(function (f) {
        var v = parts[f[0]];
        return '<div class="factor"><span>' + esc(t(f[1])) + '</span><span class="track"><i style="width:' + v + '%"></i></span><b>' + v + '</b></div>';
      }).join('') + '</div></div>' +
      '<div class="detail-section"><h4>' + esc(t('detail.history')) + '</h4><p style="font-size:10.5px;color:var(--faint);margin-bottom:6px">' + esc(t('detail.historySub')) + '</p>' +
      '<div class="dps-bars">' + dpsHistory.map(function (v, idx) {
        var h = maxDps ? Math.max(8, v / maxDps * 100) : 8;
        return '<span class="dps-bar"><i style="height:' + h + '%"></i><span>' + (2026 - 4 + idx) + '</span></span>';
      }).join('') + '</div></div>' +
      '<div class="detail-section"><h4>' + esc(t('detail.months')) + '</h4><div class="month-chips">' +
      [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(function (m) {
        return '<span class="month-chip' + (months.indexOf(m) !== -1 ? ' on' : '') + '">' + monthShort(m) + '</span>';
      }).join('') + '</div><p style="font-size:10px;color:var(--faint);margin-top:6px">' + esc(t('detail.monthsNote')) + '</p></div>' +
      '<div class="detail-section"><h4>' + esc(t('detail.metrics')) + '</h4><div class="detail-list">' +
      row(t('detail.payout'), s.payout == null ? t('detail.notMeaningful') : pct(s.payout, 0)) +
      row(t('detail.coverage'), s.fcf.toFixed(2) + '×') +
      row(t('detail.debt'), s.debt.toFixed(2) + '×') +
      row(t('detail.growth'), pct(s.dgr5, 1)) +
      row(t('detail.years'), s.yearsGrowth + (isKo() ? '년' : ' yrs')) +
      row(t('detail.freq'), freqLabel(s) + ' · ' + (D.FREQ[s.freq] || D.FREQ.quarterly).perYear + (isKo() ? '회' : '/yr')) +
      row(t('detail.ex'), s.exDate ? dateShort(nextExISO(s)) : '—') +
      row(t('detail.sector'), isKo() ? D.sectorOf(s.sector).ko : D.sectorOf(s.sector).en) +
      '</div></div>' +
      '<div class="detail-section"><h4>' + esc(t('detail.thesis')) + '</h4><p>' + esc(isKo() ? s.thesisKo : s.thesis) + '</p></div>' +
      '<div class="detail-actions">' +
      (isHeld(s.ticker)
        ? '<button class="btn ghost" type="button" disabled>' + esc(t('detail.inPortfolio')) + '</button>'
        : '<button class="btn primary" type="button" data-add-holding="' + esc(s.ticker) + '">' + esc(t('detail.addPortfolio')) + '</button>') +
      '<button class="btn ghost" type="button" data-analyze="' + esc(s.ticker) + '"><svg class="icon"><use href="#i-spark"/></svg>' + esc(t('detail.analyze')) + '</button>' +
      '</div>' +
      (s.estimated ? '<div class="detail-actions"><button class="btn ghost" type="button" data-delete-ticker="' + esc(s.ticker) + '">' + esc(t('ticker.delete')) + '</button></div>' : '');

    openDrawer(s.ticker + ' · ' + (isKo() ? '배당 상세' : 'dividend detail'), html);
  }

  function row(label, value) {
    return '<div><span>' + esc(label) + '</span><b>' + esc(value) + '</b></div>';
  }

  function openCompare() {
    var list = state.compare.map(byTicker).filter(Boolean);
    if (list.length < 2) { toast(t('compare.empty')); return; }
    var metrics = [
      { label: t('screener.col.yield'), fmt: function (s) { return pct(s.yield); }, vals: list.map(function (s) { return s.yield; }), best: 'max', bar: true },
      { label: t('screener.col.dgr'), fmt: function (s) { return pct(s.dgr5, 1); }, vals: list.map(function (s) { return s.dgr5; }), best: 'max', bar: true },
      { label: t('screener.col.payout'), fmt: function (s) { return s.payout == null ? '—' : pct(s.payout, 0); }, vals: list.map(function (s) { return s.payout; }), best: 'min', bar: false },
      { label: t('screener.col.safety'), fmt: function (s) { return String(D.safetyScore(s)); }, vals: list.map(function (s) { return D.safetyScore(s); }), best: 'max', bar: true },
      { label: t('screener.col.price'), fmt: function (s) { return priceText(s); }, vals: list.map(function (s) { return D.priceUSD(s); }), best: null, bar: false },
      { label: t('screener.col.ex'), fmt: function (s) { return s.exDate ? dateShort(nextExISO(s)) : '—'; }, vals: list.map(function () { return null; }), best: null, bar: false }
    ];
    var head = '<div class="cmp-row"><span class="cmp-label">' + esc(t('screener.col.ticker')) + '</span>' +
      list.map(function (s) { return '<span class="cmp-head"><b>' + esc(s.ticker) + '</b><span>' + esc(freqLabel(s)) + '</span></span>'; }).join('') + '</div>';
    var rows = metrics.map(function (m) {
      var clean = m.vals.filter(function (v) { return v != null && isFinite(v); });
      var target = clean.length ? (m.best === 'max' ? Math.max.apply(null, clean) : Math.min.apply(null, clean)) : null;
      var maxAbs = Math.max.apply(null, clean.map(function (v) { return Math.abs(v); })) || 1;
      return '<div class="cmp-row"><span class="cmp-label">' + esc(m.label) + '</span>' +
        list.map(function (s, i) {
          var v = m.vals[i];
          var isBest = m.best && v != null && v === target && clean.length > 1 && target !== 0;
          var w = m.bar && v != null ? (m.best === 'min' ? (1 - v / maxAbs) * 100 : v / maxAbs * 100) : 0;
          return '<span class="cmp-cell' + (isBest ? ' best' : '') + '">' +
            '<b class="cmp-val">' + esc(m.fmt(s)) + '</b>' +
            (m.bar ? '<span class="cmp-bar"><i style="width:' + clamp(w, 2, 100) + '%"></i></span>' : '') +
            (isBest ? '<em class="best-tag">' + esc(t('compare.best')) + '</em>' : '') +
            '</span>';
        }).join('') + '</div>';
    }).join('');
    openDrawer(t('compare.title'), '<p class="cmp-sub">' + esc(t('compare.sub')) + '</p>' + head + rows +
      '<p class="cmp-note">' + esc(t('screener.note', { date: D.DATA_AS_OF })) + '</p>');
  }

  /* ------------------------------------------------------------ simulator */
  function renderHoldings() {
    var rows = holdingsDetailed();
    var total = rows.reduce(function (a, r) { return a + r.value; }, 0);
    var el = $('#holdingsTable');
    var head = '<div class="holding-row head">' +
      '<span class="hc-name">' + esc(t('sim.holdings')) + '</span>' +
      '<span class="hc-input">' + esc(state.inputMode === 'shares' ? t('sim.shares') : t('sim.amount')) + '</span>' +
      '<span class="hc-value">' + esc(t('sim.value')) + '</span>' +
      '<span class="hc-income">' + esc(t('sim.income')) + '</span>' +
      '<span class="hc-weight">' + esc(t('sim.weight')) + '</span>' +
      '<span class="hc-del"></span></div>';
    if (!rows.length) {
      el.innerHTML = head + '<p class="table-empty">' + esc(t('sim.empty')) + '</p>';
    } else {
      el.innerHTML = head + rows.map(function (r) {
        var s = r.s;
        var weight = total ? r.value / total * 100 : 0;
        var inputVal = state.inputMode === 'shares' ? Math.round(r.shares * 100) / 100 : Math.round(r.value);
        return '<div class="holding-row" data-row="' + esc(s.ticker) + '">' +
          '<div class="holding-name"><span class="avatar">' + esc(badgeText(s.ticker)) + '</span><span><strong>' + esc(s.ticker) + '</strong><span>' + esc(isKo() ? s.nameKo : s.name) + '</span></span></div>' +
          '<div class="share-input"><input type="number" min="0" step="' + (state.inputMode === 'shares' ? '1' : '10') + '" value="' + inputVal + '" data-shares-input="' + esc(s.ticker) + '" aria-label="' + esc(s.ticker + ' ' + (state.inputMode === 'shares' ? t('sim.shares') : t('sim.amount'))) + '"></div>' +
          '<div class="holding-num holding-value-cell" data-value="' + esc(s.ticker) + '">' + money(r.value) + '<small>' + priceText(s) + '</small></div>' +
          '<div class="holding-num income-cell" data-income="' + esc(s.ticker) + '">' + money2(r.gross) + '<small>' + esc(isKo() ? '세전' : 'gross') + '</small></div>' +
          '<div class="holding-num holding-col-weight" data-weight="' + esc(s.ticker) + '"><span class="holding-weight">' + Math.round(weight) + '%<span class="weight-bar"><i style="width:' + weight + '%"></i></span></span></div>' +
          '<button class="icon-btn" type="button" data-remove="' + esc(s.ticker) + '" aria-label="' + esc(t('common.remove')) + '" title="' + esc(t('common.remove')) + '"><svg class="icon"><use href="#i-trash"/></svg></button>' +
          '</div>';
      }).join('');
    }
    var select = $('#addHoldingSelect');
    var available = allStocks().filter(function (s) { return !isHeld(s.ticker); });
    select.innerHTML = available.length
      ? available.map(function (s) { return '<option value="' + esc(s.ticker) + '">' + esc(s.ticker + ' · ' + (isKo() ? s.nameKo : s.name)) + '</option>'; }).join('')
      : '<option value="">' + esc(t('sim.allAdded')) + '</option>';
    $('#addHoldingBtn').disabled = !available.length;
    $('#dripSwitch').classList.toggle('is-on', state.drip);
    $('#dripSwitch').setAttribute('aria-checked', state.drip ? 'true' : 'false');
    $('#dripHint').textContent = t('sim.dripHint', { dgr: state.divGrowth.toFixed(1) });
  }

  function refreshSim() {
    var stats = portfolioStats();
    var tiles = [
      { label: t('sim.gross'), value: money(stats.gross), sub: t('overview.tile.incomeSub'), icon: 'i-bolt' },
      { label: t('sim.net'), value: money(stats.net), sub: t('overview.tile.monthlySub', { tax: pct(state.tax, 1).replace('%', '') }), icon: 'i-check', accent: true },
      { label: t('sim.monthly'), value: money2(stats.monthlyNet), sub: t('common.perMonth'), icon: 'i-arrow' },
      { label: t('sim.valueNow'), value: money(stats.value), sub: stats.rows.length + ' ' + (isKo() ? '종목' : 'holdings'), icon: 'i-search', gold: true }
    ];
    $('#simStats').innerHTML = tiles.map(function (x) {
      return '<div class="stat' + (x.accent ? ' accent' : '') + (x.gold ? ' gold' : '') + '"><span class="stat-label"><svg class="icon"><use href="#' + x.icon + '"/></svg>' + esc(x.label) + '</span><div class="stat-value">' + esc(x.value) + '</div><div class="stat-sub">' + esc(x.sub) + '</div></div>';
    }).join('');
    renderMonthly($('#monthlyChart'), stats, { height: 280 });
    renderMonthLegend(stats);
    $('#projSub').textContent = t('sim.projSub', {
      mode: state.drip ? (isKo() ? '배당 재투자' : 'DRIP on') : (isKo() ? '배당 재투자 없음' : 'no reinvestment'),
      growth: state.priceGrowth.toFixed(1),
      dgr: state.divGrowth.toFixed(1)
    });
    if (!stats.rows.length) {
      $('#dripChart').innerHTML = '<div class="chart-empty">' + esc(t('sim.empty')) + '</div>';
      $('#projTable').innerHTML = '';
      return;
    }
    var rows = projection(10);
    var dw = $('#dripChart').clientWidth || 760;
    var narrowD = dw < 520;
    $('#dripChart').innerHTML = dripChartSVG(rows, { width: narrowD ? 380 : 760, height: narrowD ? 240 : 270 });
    var tips = rows.map(function (r) {
      return '<b>' + (isKo() ? r.year + '년 차' : 'Year ' + r.year) + '</b><span>' + esc(t('sim.projNet')) + ' ' + money(r.net) + '</span><br><span>' + esc(t('sim.projValue')) + ' ' + money(r.value) + '</span>';
    });
    mountTip($('#dripChart'), tips);
    $('#projTable').innerHTML = '<table class="proj-table"><thead><tr><th>' + esc(t('sim.year')) + '</th><th>' + esc(t('sim.yearIncome')) + '</th><th>' + esc(t('sim.yearCumulative')) + '</th><th>' + esc(t('sim.yearValue')) + '</th></tr></thead><tbody>' +
      rows.map(function (r) {
        var milestone = r.year === 5 || r.year === 10;
        return '<tr class="' + (milestone ? 'is-milestone' : '') + '"><td class="milestone-tag">' + (isKo() ? r.year + '년' : 'Year ' + r.year) + (milestone ? ' <span>' + (r.year === 5 ? '5Y' : '10Y') + '</span>' : '') + '</td>' +
          '<td>' + money(r.net) + '</td><td>' + money(r.cumulative) + '</td><td>' + money(r.value) + '</td></tr>';
      }).join('') + '</tbody></table>';
    $('#monthlyChart').setAttribute('data-total', stats.gross.toFixed(2));
    void $('#monthlyChart').offsetWidth;
  }

  function renderMonthLegend(stats) {
    var used = stats.rows.map(function (r) { return r.s.ticker; });
    $('#monthLegend').innerHTML = used.map(function (tk, i) {
      return '<span class="legend-item"><i class="sw" style="background:' + PALETTE[i % PALETTE.length] + '"></i>' + esc(tk) + '</span>';
    }).join('');
  }

  function renderSimulator() {
    $('#taxSelect').innerHTML = D.TAX_RATES.map(function (r) {
      var label = r === 0 ? (isKo() ? '0% (비과세)' : '0% (none)')
        : r === 15.4 ? '15.4%' + (isKo() ? ' (한국 종합과세)' : ' (Korea)')
        : r === 15 ? '15%' + (isKo() ? ' (미국 배당)' : ' (US qualified)')
        : r + '%';
      return '<option value="' + r + '"' + (r === state.tax ? ' selected' : '') + '>' + label + '</option>';
    }).join('');
    $('#priceGrowth').value = state.priceGrowth;
    $('#priceGrowthOut').textContent = state.priceGrowth.toFixed(1) + '%';
    $('#divGrowth').value = state.divGrowth;
    $('#divGrowthOut').textContent = state.divGrowth.toFixed(1) + '%';
    $$('#inputModeSeg button').forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-mode') === state.inputMode); });
    renderHoldings();
    refreshSim();
    var fx = D.FX_KRW.toLocaleString('en-US');
    var note = $('#fxNote');
    if (!note) {
      var p = document.createElement('p');
      p.id = 'fxNote';
      p.className = 'table-note';
      p.style.border = '0';
      p.style.background = 'transparent';
      p.style.padding = '8px 0 0';
      $('#view-simulator').appendChild(p);
      note = p;
    }
    note.textContent = t('sim.fxNote', { fx: fx });
  }

  function updateHoldingRow(ticker) {
    var s = byTicker(ticker);
    if (!s) return;
    var stats = portfolioStats();
    var rows = stats.rows;
    var total = stats.value;
    var r = rows.filter(function (x) { return x.s.ticker === ticker; })[0];
    if (!r) return;
    var valEl = $('[data-value="' + ticker + '"]');
    var incEl = $('[data-income="' + ticker + '"]');
    var wEl = $('[data-weight="' + ticker + '"]');
    if (valEl) valEl.innerHTML = money(r.value) + '<small>' + priceText(s) + '</small>';
    if (incEl) incEl.innerHTML = money2(r.gross) + '<small>' + esc(isKo() ? '세전' : 'gross') + '</small>';
    if (wEl) {
      var w = total ? r.value / total * 100 : 0;
      wEl.innerHTML = '<span class="holding-weight">' + Math.round(w) + '%<span class="weight-bar"><i style="width:' + w + '%"></i></span></span>';
    }
  }

  function addHolding(ticker) {
    var s = byTicker(ticker);
    if (!s) return;
    if (isHeld(ticker)) { toast(t('toast.holdingAdded', { ticker: ticker })); return; }
    var shares = Math.max(1, Math.round((state.inputMode === 'amount' ? 1000 / D.priceUSD(s) : 10)));
    state.holdings.push({ ticker: ticker, shares: shares });
    persist();
    renderHoldings();
    refreshSim();
    renderOverview();
    toast(t('toast.holdingAdded', { ticker: ticker }));
  }

  function removeHolding(ticker) {
    state.holdings = state.holdings.filter(function (h) { return h.ticker !== ticker; });
    persist();
    renderHoldings();
    refreshSim();
    renderOverview();
    toast(t('toast.holdingRemoved', { ticker: ticker }));
  }

  /* -------------------------------------------------------------- analyst */
  function renderAnalystControls() {
    var list = allStocks().slice().sort(function (a, b) {
      var aw = isHeld(a.ticker) ? 0 : 1, bw = isHeld(b.ticker) ? 0 : 1;
      if (aw !== bw) return aw - bw;
      return a.ticker.localeCompare(b.ticker);
    });
    var sel = $('#analystTicker');
    var prev = state.analystTicker;
    sel.innerHTML = list.map(function (s) {
      return '<option value="' + esc(s.ticker) + '">' + esc(s.ticker + ' · ' + (isKo() ? s.nameKo : s.name)) + '</option>';
    }).join('');
    if (list.some(function (s) { return s.ticker === prev; })) sel.value = prev;
    else if (list.length) { sel.value = list[0].ticker; state.analystTicker = list[0].ticker; }

    $$('#scopeSeg button').forEach(function (b) { b.classList.toggle('is-active', b.getAttribute('data-scope') === state.scope); });
    $('#tickerControl').hidden = state.scope !== 'single';
    $('#modelSelect').value = state.model;

    var connected = !!state.apiKey;
    $('#keyCard').classList.toggle('is-on', connected);
    $('#keyStatus').textContent = connected ? t('analyst.keySaved') : t('analyst.keyMissing');
    $('#keyDot').classList.toggle('is-on', connected);
    $('#keyManageBtn').textContent = connected ? t('analyst.manageKey') : t('analyst.getKey');
    var pill = $('.key-pill-text');
    pill.textContent = connected ? t('top.keyOn') : t('top.key');
    $('#runBtn').disabled = state.report.streaming;
    $('#stopBtn').hidden = !state.report.streaming;
  }

  function renderAnalyst() {
    renderAnalystControls();
    var badge = $('#modeBadge');
    badge.className = 'badge ' + (state.report.mode === 'live' ? 'live' : 'demo');
    badge.textContent = state.report.mode === 'live' ? t('analyst.liveBadge') : t('analyst.demoBadge');
    $('#reportTitle').textContent = state.report.title || (isKo() ? 'Grok 배당 분석가' : 'Grok Dividend Analyst');
    $('#reportSub').textContent = state.report.sub || '';
    var body = $('#reportBody');
    if (state.report.error && !state.report.md) {
      body.innerHTML = '';
      body.style.display = 'none';
    } else {
      body.style.display = '';
      if (!state.report.md) {
        body.innerHTML = '<div class="report-empty"><span class="orb"><svg class="icon"><use href="#i-spark"/></svg></span>' +
          '<h3>' + esc(t('analyst.emptyTitle')) + '</h3><p>' + esc(t('analyst.emptyBody')) + '</p>' +
          '<button class="btn primary small" type="button" id="emptyDemoBtn"><svg class="icon"><use href="#i-bolt"/></svg>' + esc(t('analyst.emptyCta')) + '</button></div>';
        var btn = $('#emptyDemoBtn');
        if (btn) btn.addEventListener('click', function () { startAnalysis('demo'); });
      } else {
        body.innerHTML = '<div class="report-content">' + mdToHtml(state.report.md, state.report.streaming) + '</div>';
      }
    }
    $('#copyReportBtn').hidden = !state.report.md;
    $('#downloadReportBtn').hidden = !state.report.md;
    var st = $('#streamState');
    st.className = 'stream-state' + (state.report.streaming ? ' is-live' : '');
    st.textContent = state.report.streaming ? t('analyst.streaming') : state.report.md ? t('analyst.done') : '';
  }

  function reportHeaderFor(scope) {
    if (scope === 'portfolio') {
      var st = portfolioStats();
      return {
        title: isKo() ? '포트폴리오 배당 리뷰' : 'Portfolio dividend review',
        sub: st.rows.length + (isKo() ? '개 종목 · ' : ' holdings · ') + pct(st.yieldPct) + (isKo() ? ' 수익률 · ' : ' yield · ') + money(st.gross) + (isKo() ? '/년' : '/yr')
      };
    }
    var s = byTicker(state.analystTicker);
    if (!s) return { title: 'Dividend review', sub: '' };
    return {
      title: (isKo() ? s.ticker + ' 배당 리뷰' : s.ticker + ' dividend review'),
      sub: pct(s.yield) + ' ' + (isKo() ? '수익률' : 'yield') + ' · ' + (isKo() ? '안전성' : 'safety') + ' ' + D.safetyScore(s) + '/100 · ' + (isKo() ? D.sectorOf(s.sector).ko : D.sectorOf(s.sector).en)
    };
  }

  function startAnalysis(forceMode) {
    if (state.report.streaming) return;
    var scope = state.scope;
    var header = reportHeaderFor(scope);
    var hasKey = !!state.apiKey;
    var mode = forceMode === 'demo' ? 'demo' : (hasKey ? 'live' : 'demo');
    state.report = { md: '', mode: mode, streaming: true, title: header.title, sub: header.sub, time: new Date(), error: null };
    $('#errorCard').hidden = true;
    $('#reportBody').style.display = '';
    var reportPanel = $('.report-panel');
    if (reportPanel) reportPanel.classList.remove('is-compact');
    renderAnalyst();
    if (mode === 'live') runLive(scope);
    else runDemo(scope);
  }

  var streamTimer = null;
  var abortCtrl = null;

  function stopStreaming() {
    if (streamTimer) { clearInterval(streamTimer); streamTimer = null; }
    if (abortCtrl) { try { abortCtrl.abort(); } catch (e) {} abortCtrl = null; }
    state.report.streaming = false;
    renderAnalyst();
  }

  function runDemo(scope) {
    var md = buildDemoReport(scope);
    var buf = '';
    var i = 0;
    var speed = 22;
    state.report.md = '';
    state.report.streaming = true;
    $('#modeBadge').className = 'badge demo';
    renderAnalyst();
    if (streamTimer) clearInterval(streamTimer);
    streamTimer = setInterval(function () {
      var step = 14 + Math.floor(Math.random() * 17);
      var piece = md.slice(i, i + step);
      i += step;
      buf += piece;
      state.report.md = buf;
      var body = $('#reportBody');
      body.innerHTML = '<div class="report-content">' + mdToHtml(buf, true) + '</div>';
      if (i >= md.length) {
        clearInterval(streamTimer);
        streamTimer = null;
        state.report.streaming = false;
        state.report.md = md;
        state.report.time = new Date();
        renderAnalyst();
        return;
      }
      // keep the status live
      var st = $('#streamState');
      if (st) { st.className = 'stream-state is-live'; st.textContent = t('analyst.streaming'); }
    }, speed);
  }

  function buildPrompt(scope) {
    var asOf = D.DATA_AS_OF;
    var language = isKo() ? 'Korean' : 'English';
    var system = 'You are Grok, the dividend analyst inside DividendLens AI. ' +
      'You review dividend durability using ONLY the JSON snapshot provided by the app. ' +
      'Never invent prices, yields, dates or news. If a figure is missing, say so. ' +
      'Distinguish facts in the data from your judgment. Be specific and concise. ' +
      'Reply in ' + language + ' using markdown with these exact H2 sections: ' +
      '## Verdict, ## Payout safety, ## Cash flow & balance sheet, ## Policy checkpoints, ' +
      '## Sentiment checkpoints to verify, ## What would change this view. ' +
      'Keep the whole answer under 550 words. End with one italic line: this is analysis of a sample dataset, not investment advice.';
    var payload;
    if (scope === 'portfolio') {
      var stats = portfolioStats();
      payload = {
        asOf: asOf,
        scope: 'portfolio',
        taxRatePct: state.tax,
        totalValueUSD: Math.round(stats.value),
        annualGrossUSD: Math.round(stats.gross),
        blendedYieldPct: round2(stats.yieldPct),
        weightedSafetyScore: Math.round(stats.score),
        monthCoverage: stats.covered,
        topPosition: stats.top ? { ticker: stats.top.s.ticker, weightPct: round2(stats.topWeight) } : null,
        weakestHolding: stats.weakest ? { ticker: stats.weakest.s.ticker, score: D.safetyScore(stats.weakest.s) } : null,
        sectors: stats.sectors.map(function (x) { return { sector: x.key, weightPct: round2(x.pct) }; }),
        holdings: stats.rows.map(function (r) {
          return propertySnapshot(r.s, r.shares);
        })
      };
    } else {
      var s = byTicker(state.analystTicker);
      payload = { asOf: asOf, scope: 'single', security: s ? propertySnapshot(s, isHeld(s.ticker) ? sharesOf(s.ticker) : null) : null };
    }
    return [
      { role: 'system', content: system },
      { role: 'user', content: 'Snapshot:\n' + JSON.stringify(payload, null, 2) + '\n\nTask: ' + (scope === 'portfolio' ? 'Review this portfolio\u2019s dividend durability, concentration and income quality.' : 'Review this security\u2019s dividend safety and what would change the view.') + ' Follow the required sections and reply in ' + language + '.' }
    ];
  }

  function propertySnapshot(s, shares) {
    var o = {
      ticker: s.ticker, name: s.name, type: s.type, sector: s.sector, currency: s.currency,
      price: s.price, dividendYieldPct: s.yield, fiveYearDividendGrowthPct: s.dgr5,
      payoutRatioPct: s.payout, cashFlowCoverageX: s.fcf, netDebtToEbitdaX: s.debt,
      yearsOfDividendGrowth: s.yearsGrowth, frequency: s.freq, paymentMonths: D.monthsFor(s),
      nextExDate: nextExISO(s), safetyScore: D.safetyScore(s), safetyFactors: D.safetyParts(s),
      estimated: !!s.estimated
    };
    if (shares != null) o.sharesHeld = shares;
    if (s.estimated) o.note = 'Metrics locally estimated, not reported figures.';
    return o;
  }
  function round2(n) { return Math.round(n * 100) / 100; }

  function runLive(scope) {
    abortCtrl = new AbortController();
    var body = $('#reportBody');
    body.innerHTML = '<div class="report-empty"><span class="orb"><svg class="icon"><use href="#i-spark"/></svg></span><h3>' + esc(t('analyst.streaming')) + '</h3><p>' + esc(t('analyst.liveNote', { model: state.model })) + '</p></div>';
    var pending = '';
    var raf = null;
    function paint() {
      raf = null;
      body.innerHTML = '<div class="report-content">' + mdToHtml(pending, true) + '</div>';
    }
    GrokClient.chat({
      apiKey: state.apiKey,
      model: state.model,
      messages: buildPrompt(scope),
      maxTokens: 1200,
      temperature: 0.4,
      signal: abortCtrl.signal,
      onDelta: function (piece) {
        pending += piece;
        state.report.md = pending;
        if (!raf) raf = requestAnimationFrame(paint);
      }
    }).then(function (full) {
      state.report.md = full || pending;
      state.report.streaming = false;
      state.report.time = new Date();
      renderAnalyst();
    }).catch(function (err) {
      if (err && err.name === 'AbortError') return;
      state.report.streaming = false;
      renderAnalyst();
      showError(err);
    });
  }

  function showError(err) {
    var msg = err && err.message ? err.message : String(err);
    state.report.error = msg;
    var panel = $('.report-panel');
    if (panel) panel.classList.add('is-compact');
    if (!state.report.md) {
      $('#reportBody').innerHTML = '';
      $('#reportBody').style.display = 'none';
    }
    $('#errorMsg').textContent = msg;
    $('#errorCard').hidden = false;
    $('#errorDemoBtn').hidden = false;
    if (err && (err.code === 'unauthorized' || err.code === 'forbidden')) {
      $('#errorKeyBtn').hidden = false;
    } else {
      $('#errorKeyBtn').hidden = true;
    }
  }

  /* -------------------------------------------------------- demo analyst */
  function buildDemoReport(scope) {
    if (scope === 'portfolio') return demoPortfolio();
    return demoSingle(byTicker(state.analystTicker));
  }

  function verdictWord(score) {
    var g = D.safetyGrade(score);
    return window.I18N.gradeLabel(g);
  }

  function demoSingle(s) {
    if (!s) return isKo() ? '분석할 종목이 없습니다.' : 'No ticker selected.';
    var score = D.safetyScore(s);
    var parts = D.safetyParts(s);
    var payoutText = s.payout == null
      ? (isKo() ? '배당성향은 의미 있는 지표가 아닙니다(옵션 인컴 구조). 대신 분배 커버리지를 봅니다.' : 'payout ratio is not meaningful for this structure, so coverage is the metric to watch')
      : (isKo() ? '이익의 ' + s.payout + '%를 배당으로 지급합니다' : 'it pays out ' + s.payout + '% of earnings');
    var verdict = isKo()
      ? '**' + s.ticker + ' — ' + verdictWord(score) + ' (' + score + '/100).** ' + priceText(s) + ' 기준 수익률 ' + pct(s.yield) + ', 5년 배당성장률 ' + pct(s.dgr5, 1) + '. 현금흐름이 배당의 ' + s.fcf.toFixed(2) + '배를 커버하고, ' + payoutText + '.'
      : '**' + s.ticker + ' — ' + verdictWord(score) + ' (' + score + '/100).** At ' + priceText(s) + ' it yields ' + pct(s.yield) + ' with ' + pct(s.dgr5, 1) + ' five-year dividend growth. Cash flow covers the dividend ' + s.fcf.toFixed(2) + '\u00d7, and ' + payoutText + '.';
    var lines = [];
    lines.push('## ' + (isKo() ? '총평' : 'Verdict'));
    lines.push(verdict);
    lines.push('');
    lines.push('> ' + (isKo() ? '이 리포트는 샘플 데이터셋으로 로컬에서 생성된 데모입니다. 키를 연결하면 Grok-3가 실시간으로 분석합니다.' : 'This is a demo report generated locally from the sample dataset. Connect a key for a live Grok-3 analysis.'));

    lines.push('## ' + (isKo() ? '배당 안전성' : 'Payout safety'));
    var weak = [];
    if (parts.payout < 55) weak.push(isKo() ? '배당 부담' : 'payout pressure');
    if (parts.leverage < 55) weak.push(isKo() ? '재무구조' : 'balance sheet');
    if (parts.coverage < 55) weak.push(isKo() ? '현금흐름 커버리지' : 'cash-flow coverage');
    if (parts.growth < 50) weak.push(isKo() ? '배당 성장' : 'dividend growth');
    if (parts.longevity < 45) weak.push(isKo() ? '배당 성장 기록' : 'track record');
    lines.push(isKo()
      ? '- 배당 부담 점수 ' + parts.payout + '/100, 현금흐름 커버리지 ' + parts.coverage + '/100, 배당 성장 ' + parts.growth + '/100.'
      : '- Payout pressure scores ' + parts.payout + '/100, cash-flow coverage ' + parts.coverage + '/100, dividend growth ' + parts.growth + '/100.');
    lines.push(isKo()
      ? '- ' + s.yearsGrowth + '년 연속 배당 성장 기록. 장기 기록 점수 ' + parts.longevity + '/100.'
      : '- ' + s.yearsGrowth + ' consecutive years of dividend growth. Track-record score: ' + parts.longevity + '/100.');
    if (weak.length) {
      lines.push((isKo() ? '- 가장 약한 고리: **' : '- Weakest links: **') + weak.join(', ') + '**. ' + (isKo() ? '다음 실적에서 이 항목부터 확인하세요.' : 'Start with these in the next earnings report.'));
    } else {
      lines.push(isKo() ? '- 다섯 요소 모두 중간 이상입니다. 눈에 띄는 균열은 없습니다.' : '- All five factors sit at or above the middle. No obvious crack.');
    }
    if (s.type === 'ETF' && parts.longevity < 45) {
      lines.push(isKo()
        ? '- 참고: 장기 기록 점수는 50년을 기준으로 환산합니다. ' + s.yearsGrowth + '년 된 ETF라 낮게 나오는 것이지, 배당 삭감 위험이 크다는 뜻은 아닙니다.'
        : '- Note: the track-record factor scales to 50 years. A ' + s.yearsGrowth + '-year-old fund scores low on that yardstick; it is not the same as cut risk.');
    }
    if (parts.leverage < 45) {
      lines.push(isKo()
        ? '- 순부채/EBITDA가 ' + s.debt.toFixed(2) + '배로 높습니다. 금리 상승이나 재융자 시점이 배당 정책을 흔들 수 있습니다.'
        : '- Net debt/EBITDA is ' + s.debt.toFixed(2) + '\u00d7. A rate spike or a refinancing wall is the realistic threat to policy.');
    }

    lines.push('## ' + (isKo() ? '현금흐름과 재무구조' : 'Cash flow & balance sheet'));
    lines.push(isKo()
      ? '- 현금흐름 대비 배당 커버리지 ' + s.fcf.toFixed(2) + '배. ' + (s.fcf >= 1.5 ? '완충 여력이 충분한 편입니다.' : '완충 여력이 두껍지 않아 실적 하락에 민감합니다.')
      : '- Dividend coverage from cash flow is ' + s.fcf.toFixed(2) + '\u00d7. ' + (s.fcf >= 1.5 ? 'That leaves a reasonable buffer.' : 'The buffer is thin enough that an earnings miss would matter.'));

    lines.push(isKo()
      ? '- 순부채/EBITDA ' + s.debt.toFixed(2) + '배. ' + (s.debt <= 1.5 ? '재무구조가 보수적입니다.' : s.debt <= 3 ? '관리 가능하지만 여유가 크지 않습니다.' : '레버리지가 높아 배당 우선순위를 계속 확인해야 합니다.')
      : '- Net debt/EBITDA is ' + s.debt.toFixed(2) + '\u00d7. ' + (s.debt <= 1.5 ? 'The balance sheet is conservative.' : s.debt <= 3 ? 'Manageable, without much headroom.' : 'Leverage is high enough that dividend priority needs watching.'));
    lines.push(isKo()
      ? '- 주당 연간 배당은 ' + (s.currency === 'KRW' ? '₩' + num(Math.round(D.annualDPS(s))) : money2(D.annualDPS(s))) + ', ' + freqLabel(s) + ' 지급(' + D.monthsFor(s).length + '회/년)입니다.'
      : '- The annual dividend is ' + (s.currency === 'KRW' ? '₩' + num(Math.round(D.annualDPS(s))) : money2(D.annualDPS(s))) + ', paid ' + freqLabel(s).toLowerCase() + ' (' + D.monthsFor(s).length + '\u00d7 a year).');

    lines.push('## ' + (isKo() ? '정책 체크포인트' : 'Policy checkpoints'));
    lines.push(isKo()
      ? '- 다음 배당락일은 ' + dateShort(nextExISO(s)) + '입니다. 실제 일정은 증권사 공지로 다시 확인하세요.'
      : '- Next ex-dividend date in the dataset: ' + dateShort(nextExISO(s)) + '. Confirm it with your broker before acting.');
    lines.push(isKo()
      ? '- 최근 10-K/10-Q에서 배당 발표문, 자사주 매입, 특별배당 여부를 확인하세요.'
      : '- In the latest 10-K/10-Q, check the dividend declaration, buyback authorisation and any special dividend.');
    lines.push(isKo()
      ? '- 배당성향이 ' + (s.payout == null ? '커버리지 기준을 벗어나' : '3년 평균보다 크게') + ' 움직이면 정책 변화의 신호일 수 있습니다.'
      : '- A payout ratio moving well above its three-year average would be the first policy signal.');
    if (s.type === 'ETF') {
      lines.push(isKo()
        ? '- ETF는 개별 기업처럼 배당을 "선언"하지 않습니다. 분배금은 구성종목 배당과 옵션 프리미엄에서 나오므로, 최근 분배 내역과 NAV 대비 프리미엄을 확인하세요.'
        : '- An ETF does not declare a dividend like a company. Distributions come from holdings and option premium, so check the recent distribution history and premium to NAV.');
    }

    lines.push('## ' + (isKo() ? '확인할 센티멘트 체크포인트' : 'Sentiment checkpoints to verify'));
    lines.push(isKo()
      ? '- X에서 "' + s.ticker + ' dividend cut", "' + s.ticker + ' guidance"' + '를 검색해 최근 90일 언급을 확인하세요.'
      : '- Search X for "' + s.ticker + ' dividend cut" and "' + s.ticker + ' guidance" over the last 90 days.');
    lines.push(isKo()
      ? '- 다음 실적 발표일 전후로 애널리스트의 잉여현금흐름 추정치 변화를 확인하세요.'
      : '- Around the next earnings date, watch revisions to free-cash-flow estimates.');
    lines.push(isKo()
      ? '- ' + (isKo() ? D.sectorOf(s.sector).ko : D.sectorOf(s.sector).en) + ' 섹터의 금리·정책 뉴스가 이 종목의 할인율에 영향을 줍니다.'
      : '- Rate and policy news in ' + D.sectorOf(s.sector).en + ' feeds straight into this name\u2019s discount rate.');
    lines.push(isKo()
      ? '- 데모 모드에서는 X를 직접 조회하지 않습니다. 위 항목은 사람이 확인할 체크리스트입니다.'
      : '- Demo mode does not query X. These are checkpoints for a human to verify, not live findings.');

    lines.push('## ' + (isKo() ? '이 판단을 바꿀 변수' : 'What would change this view'));
    var trigger = s.payout == null ? 1.0 : (s.payout + 15) / 100;
    lines.push(isKo()
      ? '- 배당 커버리지가 ' + Math.max(1.0, s.fcf - 0.35).toFixed(2) + '배 아래로 떨어지거나, 배당성향이 ' + (s.payout == null ? '분배 커버리지 1.0배 미만' : Math.round(s.payout + 15) + '%를 넘어서면') + ' 안전성 점수를 낮춰야 합니다.'
      : '- Coverage falling below ' + Math.max(1.0, s.fcf - 0.35).toFixed(2) + '\u00d7' + (s.payout == null ? ' or distribution coverage under 1.0\u00d7' : ', or payout above ' + Math.round(s.payout + 15) + '%') + ', would lower the safety score.');
    lines.push(isKo()
      ? '- 배당을 동결하거나 삭감하면 모델과 무관하게 논지가 무효가 됩니다. 그 전에 나오는 신호는 부채 조달 비용 상승과 가이던스 하향입니다.'
      : '- A freeze or cut invalidates the thesis regardless of the model. The earlier signals are refinancing costs and guidance cuts.');
    lines.push(isKo()
      ? '- 반대로 커버리지가 개선되고 부채가 줄면 같은 수익률에서도 안전성 점수는 올라갑니다.'
      : '- Conversely, improving coverage and falling leverage raise the score at the same yield.');
    lines.push('');
    lines.push('---');
    lines.push('*' + (isKo() ? '샘플 데이터셋에 대한 분석이며 투자 조언이 아닙니다. 모든 수치는 공시 자료로 확인하세요.' : 'Analysis of a sample dataset, not investment advice. Verify every figure with company filings.') + '*');
    return lines.join('\n');
  }

  function demoPortfolio() {
    var st = portfolioStats();
    if (!st.rows.length) return isKo() ? '포트폴리오에 종목이 없습니다.' : 'The portfolio is empty.';
    var weakest = st.weakest;
    var top = st.top;
    var maxMonth = st.months.slice().sort(function (a, b) { return b.total - a.total; })[0];
    var minPaid = st.months.filter(function (m) { return m.total > 0; }).sort(function (a, b) { return a.total - b.total; })[0];
    var lines = [];
    lines.push('## ' + (isKo() ? '총평' : 'Verdict'));
    lines.push(isKo()
      ? '**' + st.rows.length + '개 종목, 혼합 수익률 ' + pct(st.yieldPct) + ', 세전 연간 배당 ' + money(st.gross) + '.** 가중 안전성 점수는 ' + Math.round(st.score) + '/100이고, 세후 월평균은 ' + money2(st.monthlyNet) + '입니다.'
      : '**' + st.rows.length + ' holdings, ' + pct(st.yieldPct) + ' blended yield, ' + money(st.gross) + ' a year before tax.** The value-weighted safety score is ' + Math.round(st.score) + '/100, and the after-tax average month is ' + money2(st.monthlyNet) + '.');
    lines.push('');
    lines.push('> ' + (isKo() ? '이 리포트는 샘플 데이터셋으로 로컬에서 생성된 데모입니다. 키를 연결하면 Grok-3가 실시간으로 분석합니다.' : 'This is a demo report generated locally from the sample dataset. Connect a key for a live Grok-3 analysis.'));

    lines.push('## ' + (isKo() ? '집중도' : 'Concentration'));
    if (top) {
      lines.push(isKo()
        ? '- 가장 큰 비중은 **' + top.s.ticker + ' ' + pct(st.topWeight, 1) + '** (' + money(top.value) + ')입니다. ' + (st.topWeight > 40 ? '한 종목이 절반에 가까워, 그 종목의 배당 정책이 전체 인컴을 좌우합니다.' : '단일 종목 비중은 관리 가능한 범위입니다.')
        : '- The largest position is **' + top.s.ticker + ' at ' + pct(st.topWeight, 1) + '** (' + money(top.value) + '). ' + (st.topWeight > 40 ? 'One name drives close to half the portfolio, so its policy sets the income.' : 'Single-name weight is within a manageable range.'));
    }
    if (st.sectors.length) {
      var sec = st.sectors[0];
      var secName = isKo() ? D.sectorOf(sec.key).ko : D.sectorOf(sec.key).en;
      lines.push(isKo()
        ? '- 가장 큰 섹터는 ' + secName + ' ' + pct(sec.pct, 1) + '입니다. ' + (sec.pct > 50 ? '섹터 집중이 커서 같은 충격에 함께 흔들릴 수 있습니다.' : '섹터 분산은 나쁘지 않습니다.')
        : '- The largest sector is ' + secName + ' at ' + pct(sec.pct, 1) + '. ' + (sec.pct > 50 ? 'That is concentrated enough for one shock to hit several holdings together.' : 'Sector spread is reasonable.'));
    }

    lines.push('## ' + (isKo() ? '인컴의 질' : 'Income quality'));
    lines.push(isKo()
      ? '- 가중 안전성 점수 ' + Math.round(st.score) + '/100. 가장 약한 고리는 **' + (weakest ? weakest.s.ticker + ' (' + D.safetyScore(weakest.s) + '/100)' : '—') + '**입니다.'
      : '- Weighted safety score ' + Math.round(st.score) + '/100. The weakest link is **' + (weakest ? weakest.s.ticker + ' (' + D.safetyScore(weakest.s) + '/100)' : '—') + '**.');
    lines.push(isKo()
      ? '- 연중 ' + st.covered + '/12개월에 현금이 들어옵니다. ' + (st.covered === 12 ? '매달 지급되어 현금흐름이 매끄럽습니다.' : '지급이 없는 달이 있어 생활비 계획에서 완충이 필요합니다.')
      : '- Cash arrives in ' + st.covered + '/12 months. ' + (st.covered === 12 ? 'Every month is covered, so the cash flow is smooth.' : 'Some months pay nothing, so budget a buffer for those.'));
    if (maxMonth && minPaid) {
      lines.push(isKo()
        ? '- 가장 큰 달은 ' + monthName(maxMonth.m) + ' ' + money2(maxMonth.total * (1 - state.tax / 100)) + ', 가장 작은 지급월은 ' + monthName(minPaid.m) + ' ' + money2(minPaid.total * (1 - state.tax / 100)) + '입니다.'
        : '- The biggest month is ' + monthName(maxMonth.m) + ' at ' + money2(maxMonth.total * (1 - state.tax / 100)) + '; the smallest paying month is ' + monthName(minPaid.m) + ' at ' + money2(minPaid.total * (1 - state.tax / 100)) + '.');
    }
    lines.push(isKo()
      ? '- 세율 ' + pct(state.tax, 1) + ' 적용 시 세후 연간 ' + money(st.net) + '입니다. 세율을 바꾸면 전체 그림이 달라집니다.'
      : '- At a ' + pct(state.tax, 1) + ' tax rate the after-tax total is ' + money(st.net) + '. Changing the rate changes the whole picture.');

    lines.push('## ' + (isKo() ? '정책 체크포인트' : 'Policy checkpoints'));
    lines.push(isKo()
      ? '- 각 종목의 다음 배당락일과 지급 주기를 증권사 일정으로 확인하세요. 데이터셋 날짜는 예시입니다.'
      : '- Confirm each next ex-date and payment cadence with your broker. The dates here are illustrative.');
    lines.push(isKo()
      ? '- 상위 2개 종목의 최근 배당 발표문을 읽고, 배당성향과 가이던스가 바뀌었는지 확인하세요.'
      : '- Read the two largest holdings\u2019 latest dividend announcements for payout and guidance changes.');
    lines.push(isKo()
      ? '- ETF 비중이 크다면 분배금의 원천(구성종목 배당 vs 옵션 프리미엄)을 구분해 보세요. 옵션 인컴은 주가 상승을 제한합니다.'
      : '- For ETF weight, separate distributions funded by holdings from option premium; option income caps upside.');

    lines.push('## ' + (isKo() ? '확인할 센티멘트 체크포인트' : 'Sentiment checkpoints to verify'));
    lines.push(isKo()
      ? '- X에서 "' + (top ? top.s.ticker : '') + ' dividend"' + '와 "' + (weakest ? weakest.s.ticker : '') + ' dividend cut"' + '를 검색해 최근 논조를 확인하세요.'
      : '- On X, search "' + (top ? top.s.ticker : '') + ' dividend"' + ' and "' + (weakest ? weakest.s.ticker : '') + ' dividend cut"' + ' for the current tone.');
    lines.push(isKo()
      ? '- 금리·신용 스프레드 뉴스가 리츠·BDC·고배당 종목의 할인율에 미치는 영향을 함께 보세요.'
      : '- Watch how rate and credit-spread news moves the discount rates on the REIT, BDC and high-yield names.');
    lines.push(isKo()
      ? '- 데모 모드에서는 X를 직접 조회하지 않습니다. 위 항목은 사람이 확인할 체크리스트입니다.'
      : '- Demo mode does not query X. These are checkpoints for a human to verify, not live findings.');

    lines.push('## ' + (isKo() ? '이 판단을 바꿀 변수' : 'What would change this view'));
    lines.push(isKo()
      ? '- 한 종목 비중이 35%를 넘거나, 가중 안전성 점수가 60 아래로 내려가면 구성을 다시 봐야 합니다.'
      : '- A single name above 35%, or a weighted safety score below 60, would call for a rethink.');
    lines.push(isKo()
      ? '- 가장 약한 고리인 ' + (weakest ? weakest.s.ticker : '—') + '의 커버리지가 1.0배 아래로 떨어지면 인컴의 질이 달라집니다.'
      : '- If coverage at the weakest link (' + (weakest ? weakest.s.ticker : '—') + ') falls below 1.0\u00d7, the quality of the income changes.');
    lines.push(isKo()
      ? '- 세율이 오르면 세후 월평균이 줄어드니, 생활비 계획은 세전이 아니라 세후로 세우세요.'
      : '- A higher tax rate lowers the after-tax month, so plan spending on the after-tax figure.');
    lines.push('');
    lines.push('---');
    lines.push('*' + (isKo() ? '샘플 데이터셋에 대한 분석이며 투자 조언이 아닙니다. 모든 수치는 공시 자료로 확인하세요.' : 'Analysis of a sample dataset, not investment advice. Verify every figure with company filings.') + '*');
    return lines.join('\n');
  }

  /* ----------------------------------------------------------- markdown */
  function inlineMd(s) {
    s = esc(s);
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
    s = s.replace(/`([^`]+)`/g, '<code>$1</code>');
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return s;
  }

  function mdToHtml(md, streaming) {
    var lines = String(md || '').replace(/\r/g, '').split('\n');
    var out = [];
    var i = 0;
    function flush(list, ordered) {
      if (!list.length) return;
      out.push(ordered ? '<ol>' : '<ul>');
      list.forEach(function (item) { out.push('<li>' + inlineMd(item) + '</li>'); });
      out.push(ordered ? '</ol>' : '</ul>');
      list.length = 0;
    }
    var para = [];
    function flushPara() {
      if (!para.length) return;
      out.push('<p>' + inlineMd(para.join(' ')) + '</p>');
      para.length = 0;
    }
    var ul = [];
    var ol = [];
    while (i < lines.length) {
      var line = lines[i];
      var trimmed = line.trim();
      if (!trimmed) { flushPara(); flush(ul, false); flush(ol, true); i++; continue; }
      var h = line.match(/^(#{1,4})\s+(.*)$/);
      if (h) {
        flushPara(); flush(ul, false); flush(ol, true);
        var n = h[1].length;
        var lvl = n <= 2 ? 2 : n === 3 ? 3 : 4;
        out.push('<h' + lvl + '>' + inlineMd(h[2]) + '</h' + lvl + '>');
        i++; continue;
      }
      if (/^([-*_])\1{2,}$/.test(trimmed)) { flushPara(); flush(ul, false); flush(ol, true); out.push('<hr>'); i++; continue; }
      if (/^>\s?/.test(trimmed)) {
        flushPara(); flush(ul, false); flush(ol, true);
        out.push('<blockquote>' + inlineMd(trimmed.replace(/^>\s?/, '')) + '</blockquote>');
        i++; continue;
      }
      var li = line.match(/^\s*[-*+]\s+(.*)$/);
      if (li) {
        flushPara(); flush(ol, true);
        ul.push(li[1]); i++; continue;
      }
      var oli = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (oli) {
        flushPara(); flush(ul, false);
        ol.push(oli[1]); i++; continue;
      }
      if (trimmed.indexOf('|') !== -1 && i + 1 < lines.length && /^\s*\|?[\s:\-|]+\|?\s*$/.test(lines[i + 1])) {
        flushPara(); flush(ul, false); flush(ol, true);
        var header = trimmed.replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (x) { return x.trim(); });
        i += 2;
        var rows = [];
        while (i < lines.length && lines[i].trim().indexOf('|') !== -1) {
          rows.push(lines[i].trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (x) { return x.trim(); }));
          i++;
        }
        out.push('<table><thead><tr>' + header.map(function (c) { return '<th>' + inlineMd(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + inlineMd(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>');
        continue;
      }
      para.push(trimmed);
      i++;
    }
    flushPara(); flush(ul, false); flush(ol, true);
    var html = out.join('');
    if (streaming) html += '<span class="stream-caret"></span>';
    return html;
  }

  /* ------------------------------------------------------------- key/modal */
  function openKeyModal() {
    state.lastFocus = document.activeElement;
    $('#keyModal').hidden = false;
    $('#keyError').hidden = true;
    var input = $('#keyInput');
    input.value = '';
    input.type = 'password';
    $('#keyReveal').textContent = t('key.show');
    $('#keyClearBtn').hidden = !state.apiKey;
    setTimeout(function () { input.focus(); }, 40);
  }
  function closeKeyModal() {
    $('#keyModal').hidden = true;
    if (state.lastFocus && state.lastFocus.focus) state.lastFocus.focus();
  }
  function saveKey(key) {
    state.apiKey = key;
    persist();
    renderAnalystControls();
    closeKeyModal();
    toast(t('key.saved'));
  }

  function openTickerModal() {
    state.lastFocus = document.activeElement;
    $('#tickerModal').hidden = false;
    $('#tickerError').hidden = true;
    $('#tickerForm').reset();
    setTimeout(function () { $('#tSymbol').focus(); }, 40);
  }
  function closeTickerModal() {
    $('#tickerModal').hidden = true;
    if (state.lastFocus && state.lastFocus.focus) state.lastFocus.focus();
  }

  function closeAllOverlays() {
    if (!$('#keyModal').hidden) closeKeyModal();
    if (!$('#tickerModal').hidden) { $('#tickerModal').hidden = true; }
    if (!$('#drawer').hidden) closeDrawer();
    if (!$('#backdrop').hidden) $('#backdrop').hidden = true;
    document.body.style.overflow = '';
  }

  var toastTimer = null;
  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.classList.add('is-on');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 2600);
  }

  /* -------------------------------------------------------------- draw nav */
  var VIEWS = ['overview', 'screener', 'simulator', 'analyst'];
  function go(view, push) {
    if (VIEWS.indexOf(view) === -1) view = 'overview';
    state.view = view;
    $$('.view').forEach(function (v) { v.hidden = v.getAttribute('data-view') !== view; });
    $$('.tab').forEach(function (tab) {
      var on = tab.getAttribute('data-view') === view;
      tab.classList.toggle('is-active', on);
      tab.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    if (push !== false) {
      try { history.replaceState(null, '', '#' + view); } catch (e) {}
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
    if (view === 'analyst') renderAnalyst();
    if (view === 'simulator') { renderHoldings(); refreshSim(); }
    if (view === 'screener') renderScreener();
  }

  /* ------------------------------------------------------------ listeners */
  function bind() {
    $$('.tab').forEach(function (tab) {
      tab.addEventListener('click', function () { go(tab.getAttribute('data-view')); });
    });

    document.addEventListener('click', function (e) {
      var goEl = e.target.closest('[data-go]');
      if (goEl) { e.preventDefault(); go(goEl.getAttribute('data-go')); return; }

      var star = e.target.closest('[data-star]');
      if (star) {
        e.stopPropagation();
        var tk = star.getAttribute('data-star');
        toggleWatch(tk);
        return;
      }
      var un = e.target.closest('[data-uncompare]');
      if (un) { toggleCompare(un.getAttribute('data-uncompare'), false); return; }

      var addHold = e.target.closest('[data-add-holding]');
      if (addHold) {
        e.preventDefault();
        addHolding(addHold.getAttribute('data-add-holding'));
        closeDrawer();
        return;
      }
      var del = e.target.closest('[data-delete-ticker]');
      if (del) {
        var dk = del.getAttribute('data-delete-ticker');
        state.custom = state.custom.filter(function (s) { return s.ticker !== dk; });
        state.watchlist = state.watchlist.filter(function (x) { return x !== dk; });
        state.holdings = state.holdings.filter(function (h) { return h.ticker !== dk; });
        persist();
        closeDrawer();
        renderAll();
        toast(t('ticker.deleted', { ticker: dk }));
        return;
      }
      var analyze = e.target.closest('[data-analyze]');
      if (analyze) {
        e.preventDefault();
        state.scope = 'single';
        state.analystTicker = analyze.getAttribute('data-analyze');
        closeDrawer();
        go('analyst');
        renderAnalyst();
        return;
      }
      var remove = e.target.closest('[data-remove]');
      if (remove) {
        removeHolding(remove.getAttribute('data-remove'));
        return;
      }
      var closeModalBtn = e.target.closest('[data-close-modal]');
      if (closeModalBtn) {
        var id = closeModalBtn.getAttribute('data-close-modal');
        if (id === 'keyModal') closeKeyModal(); else $('#tickerModal').hidden = true;
        return;
      }
      if (e.target.classList && e.target.classList.contains('modal')) {
        e.target.hidden = true;
        document.body.style.overflow = '';
        return;
      }

      var row = e.target.closest('tr[data-ticker], .watch-row[data-ticker], .upcoming-row[data-ticker]');
      if (row) {
        if (e.target.closest('button, input, a, select')) return;
        openDetail(row.getAttribute('data-ticker'));
      }
    });

    document.addEventListener('change', function (e) {
      var cb = e.target.closest('[data-compare]');
      if (cb) { toggleCompare(cb.getAttribute('data-compare'), cb.checked); return; }
    });

    $$('.sortable').forEach(function (th) {
      th.addEventListener('click', function () {
        var key = th.getAttribute('data-sort');
        if (state.sort.key === key) state.sort.dir *= -1;
        else state.sort = { key: key, dir: key === 'ticker' || key === 'freq' || key === 'sector' ? 1 : -1 };
        renderScreener();
      });
    });

    $('#searchInput').addEventListener('input', function (e) {
      state.query = e.target.value;
      renderScreener();
    });
    $('#sectorFilter').addEventListener('change', function (e) {
      state.sector = e.target.value;
      renderScreener();
    });
    $('#watchOnly').addEventListener('change', function (e) {
      state.watchOnly = e.target.checked;
      renderScreener();
    });
    $('#compareBtn').addEventListener('click', openCompare);
    $('#addTickerBtn').addEventListener('click', openTickerModal);

    $('#keyBtn').addEventListener('click', openKeyModal);
    $('#keyManageBtn').addEventListener('click', openKeyModal);
    $('#errorKeyBtn').addEventListener('click', openKeyModal);
    $('#keyReveal').addEventListener('click', function () {
      var input = $('#keyInput');
      var show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      this.textContent = show ? t('key.hide') : t('key.show');
    });
    $('#keyForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var val = $('#keyInput').value.trim();
      if (!val) {
        if (state.apiKey) { closeKeyModal(); return; }
        $('#keyError').textContent = t('key.invalid');
        $('#keyError').hidden = false;
        return;
      }
      if (!/^xai-[A-Za-z0-9_\-]{8,}$/.test(val)) {
        $('#keyError').textContent = t('key.invalid');
        $('#keyError').hidden = false;
        return;
      }
      saveKey(val);
    });
    $('#keyClearBtn').addEventListener('click', function () {
      state.apiKey = '';
      persist();
      $('#keyInput').value = '';
      $('#keyClearBtn').hidden = true;
      $('#keyError').hidden = true;
      renderAnalystControls();
      toast(t('key.cleared'));
    });

    $('#themeBtn').addEventListener('click', function () {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', state.theme);
      persist();
      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', state.theme === 'dark' ? '#080d12' : '#f3f6f9');
    });

    $('#langBtn').addEventListener('click', function () {
      state.language = state.language === 'ko' ? 'en' : 'ko';
      window.I18N.setLang(state.language);
      if (state.report.md && state.report.mode === 'demo') {
        var head = reportHeaderFor(state.scope);
        state.report.title = head.title;
        state.report.sub = head.sub;
        state.report.md = buildDemoReport(state.scope);
      }
      persist();
      applyI18n();
      renderAll();
    });

    $('#drawerClose').addEventListener('click', closeDrawer);
    $('#backdrop').addEventListener('click', function () {
      if (!$('#drawer').hidden) closeDrawer();
      else $('#backdrop').hidden = true;
    });

    $('#resetBtn').addEventListener('click', function () {
      state.holdings = D.DEFAULT_HOLDINGS.map(function (h) { return { ticker: h.ticker, shares: h.shares }; });
      persist();
      renderHoldings();
      refreshSim();
      renderOverview();
      toast(t('toast.reset'));
    });

    $$('#inputModeSeg button').forEach(function (b) {
      b.addEventListener('click', function () {
        state.inputMode = b.getAttribute('data-mode');
        persist();
        renderHoldings();
      });
    });

    $('#addHoldingBtn').addEventListener('click', function () {
      var tk = $('#addHoldingSelect').value;
      if (tk) addHolding(tk);
    });

    $('#holdingsTable').addEventListener('input', function (e) {
      var input = e.target.closest('[data-shares-input]');
      if (!input) return;
      var ticker = input.getAttribute('data-shares-input');
      var s = byTicker(ticker);
      if (!s) return;
      var raw = parseFloat(String(input.value).replace(/,/g, ''));
      var shares = 0;
      if (isFinite(raw) && raw >= 0) {
        shares = state.inputMode === 'shares' ? raw : raw / D.priceUSD(s);
      }
      var h = state.holdings.filter(function (x) { return x.ticker === ticker; })[0];
      if (h) h.shares = shares;
      persist();
      updateHoldingRow(ticker);
      refreshSim();
      renderOverview();
    });

    $('#taxSelect').addEventListener('change', function (e) {
      state.tax = parseFloat(e.target.value);
      persist();
      refreshSim();
      renderOverview();
      renderAnalyst();
    });
    $('#priceGrowth').addEventListener('input', function (e) {
      state.priceGrowth = parseFloat(e.target.value);
      $('#priceGrowthOut').textContent = state.priceGrowth.toFixed(1) + '%';
      persist();
      refreshSim();
    });
    $('#divGrowth').addEventListener('input', function (e) {
      state.divGrowth = parseFloat(e.target.value);
      $('#divGrowthOut').textContent = state.divGrowth.toFixed(1) + '%';
      $('#dripHint').textContent = t('sim.dripHint', { dgr: state.divGrowth.toFixed(1) });
      persist();
      refreshSim();
    });
    $('#dripSwitch').addEventListener('click', function () {
      state.drip = !state.drip;
      persist();
      renderHoldings();
      refreshSim();
    });

    $$('#scopeSeg button').forEach(function (b) {
      b.addEventListener('click', function () {
        state.scope = b.getAttribute('data-scope');
        renderAnalystControls();
      });
    });
    $('#analystTicker').addEventListener('change', function (e) {
      state.analystTicker = e.target.value;
    });
    $('#modelSelect').addEventListener('change', function (e) {
      state.model = e.target.value;
      persist();
    });
    $('#runBtn').addEventListener('click', function () { startAnalysis(); });
    $('#demoRunBtn').addEventListener('click', function () { startAnalysis('demo'); });
    $('#stopBtn').addEventListener('click', stopStreaming);
    $('#errorDemoBtn').addEventListener('click', function () { startAnalysis('demo'); });
    $('#emptyDemoBtn') && $('#emptyDemoBtn').addEventListener('click', function () { startAnalysis('demo'); });

    $('#copyReportBtn').addEventListener('click', function () {
      var text = state.report.md;
      if (!text) return;
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () { toast(isKo() ? '클립보드에 복사했습니다.' : 'Copied to clipboard.'); });
      } else {
        toast(isKo() ? '이 브라우저에서는 복사를 지원하지 않습니다.' : 'Copy is not available in this browser.');
      }
    });
    $('#downloadReportBtn').addEventListener('click', function () {
      var text = state.report.md;
      if (!text) return;
      var head = '# ' + state.report.title + '\n\n' + (state.report.mode === 'live' ? 'Live Grok (' + state.model + ')' : 'Demo report') + ' · DividendLens AI · ' + new Date().toISOString() + '\n\n';
      var blob = new Blob([head + text], { type: 'text/markdown;charset=utf-8' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'dividendlens-' + (isKo() ? 'report' : 'report') + '.md';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    });

    $('#tickerForm').addEventListener('submit', function (e) {
      e.preventDefault();
      var sym = $('#tSymbol').value.trim().toUpperCase();
      var err = $('#tickerError');
      err.hidden = true;
      if (!/^[A-Z0-9.\-]{1,12}$/.test(sym)) {
        err.textContent = isKo() ? '티커는 영문·숫자 1~12자리로 입력하세요.' : 'Use 1–12 letters, digits, dots or dashes.';
        err.hidden = false;
        return;
      }
      if (byTicker(sym)) {
        err.textContent = t('ticker.exists');
        err.hidden = false;
        return;
      }
      var opts = {};
      var price = parseFloat($('#tPrice').value);
      var y = parseFloat($('#tYield').value);
      var dgr = parseFloat($('#tDgr').value);
      var payout = parseFloat($('#tPayout').value);
      if (isFinite(price)) opts.price = price;
      if (isFinite(y)) opts.yield = y;
      if (isFinite(dgr)) opts.dgr5 = dgr;
      if (isFinite(payout)) opts.payout = payout;
      opts.freq = $('#tFreq').value;
      opts.sector = $('#tSector').value;
      var est = !(isFinite(price) && isFinite(y) && isFinite(dgr) && isFinite(payout));
      var custom = D.buildCustomTicker(sym, $('#tName').value.trim(), opts);
      custom.estimated = est;
      custom.months = null;
      state.custom.push(custom);
      persist();
      closeTickerModal();
      renderSectorFilter();
      renderScreener();
      renderOverview();
      renderAnalystControls();
      renderHoldings();
      toast(t('ticker.added', { ticker: sym }));
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeAllOverlays();
    });

    window.addEventListener('hashchange', function () {
      var h = location.hash.replace('#', '');
      if (VIEWS.indexOf(h) !== -1 && h !== state.view) go(h, false);
    });
  }

  function toggleWatch(ticker) {
    var i = state.watchlist.indexOf(ticker);
    if (i === -1) {
      state.watchlist.push(ticker);
      toast(t('toast.watchAdded', { ticker: ticker }));
    } else {
      state.watchlist.splice(i, 1);
      toast(t('toast.watchRemoved', { ticker: ticker }));
    }
    persist();
    renderWatchlist();
    renderScreener();
    renderHoldings();
  }

  /* ------------------------------------------------------------------ init */
  function buildModalSelects() {
    var freqSel = $('#tFreq');
    var freqVal = freqSel.value;
    freqSel.innerHTML = Object.keys(D.FREQ).map(function (k) {
      return '<option value="' + k + '">' + esc(isKo() ? D.FREQ[k].ko : D.FREQ[k].en) + '</option>';
    }).join('');
    if (freqVal) freqSel.value = freqVal;
    var secSel = $('#tSector');
    var secVal = secSel.value;
    secSel.innerHTML = D.SECTORS.filter(function (s) { return s.key !== 'custom'; }).map(function (s) {
      return '<option value="' + s.key + '">' + esc(isKo() ? s.ko : s.en) + '</option>';
    }).join('');
    if (secVal) secSel.value = secVal;
  }

  function renderAll() {
    buildModalSelects();
    renderSectorFilter();
    renderOverview();
    renderScreener();
    renderSimulator();
    renderAnalyst();
    $('#footerDate').textContent = t('footer.data', { date: D.DATA_AS_OF });
    $('#analystTicker') && ($('#analystTicker').value = state.analystTicker);
  }

  function init() {
    window.I18N.setLang(state.language);
    document.documentElement.setAttribute('data-theme', state.theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', state.theme === 'dark' ? '#080d12' : '#f3f6f9');

    applyI18n();
    bind();
    renderAll();

    var h = location.hash.replace('#', '');
    if (VIEWS.indexOf(h) !== -1) go(h, false);
    else go('overview', false);

    console.info('%cDividendLens AI', 'color:#3ddc97;font-weight:700', 'ready · sample dataset ' + D.DATA_AS_OF);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
