/* ==========================================================================
   data.js — the reference dataset behind DividendLens AI.

   This is a hand-curated, ILLUSTRATIVE snapshot for a public demo, not a live
   market feed. Prices, yields and payout figures are rounded to realistic
   values and every screen that shows them labels them as sample data.
   The app never pretends these are real-time quotes.
   ========================================================================== */
(function (global) {
  'use strict';

  var DATA_AS_OF = '2026-12-05';
  var FX_KRW = 1380; // illustrative KRW per USD, used only for mixed-currency totals
  var DEFAULT_TAX = 15.4; // Korea composite dividend income tax rate
  var TAX_RATES = [0, 15.4, 15, 22, 30];

  var SECTORS = [
    { key: 'etf', en: 'Dividend ETF', ko: '배당 ETF', color: '#5eead4' },
    { key: 'staples', en: 'Consumer Staples', ko: '필수 소비재', color: '#fbbf24' },
    { key: 'tech', en: 'Technology', ko: '기술', color: '#818cf8' },
    { key: 'semi', en: 'Semiconductors', ko: '반도체', color: '#c084fc' },
    { key: 'reit', en: 'Real Estate', ko: '리츠', color: '#fb923c' },
    { key: 'health', en: 'Health Care', ko: '헬스케어', color: '#34d399' },
    { key: 'telecom', en: 'Telecom', ko: '통신', color: '#60a5fa' },
    { key: 'financial', en: 'Financials / BDC', ko: '금융 / BDC', color: '#f472b6' },
    { key: 'custom', en: 'Custom', ko: '직접 추가', color: '#94a3b8' }
  ];

  /* Frequency → payout months in a calendar year. */
  var FREQ = {
    monthly: { en: 'Monthly', ko: '월배당', months: [1,2,3,4,5,6,7,8,9,10,11,12], perYear: 12 },
    quarterly: { en: 'Quarterly', ko: '분기', months: null, perYear: 4 },
    semiannual: { en: 'Semi-annual', ko: '반기', months: null, perYear: 2 },
    annual: { en: 'Annual', ko: '연 1회', months: null, perYear: 1 }
  };

  /* ---------------------------------------------------------------------
     The universe. `payout` is the dividend as % of earnings (AFFO for REITs,
     cash flow for BDCs/ETFs); null means "not meaningful — see coverage".
     `fcf` is cash-flow coverage of the dividend (×). `debt` is net debt /
     EBITDA (×). `yearsGrowth` is consecutive years of higher dividends.
     `adjust` is a small qualitative tweak (structure, concentration, policy
     risk) applied on top of the factor model.
     --------------------------------------------------------------------- */
  var STOCKS = [
    {
      ticker: 'SCHD', name: 'Schwab U.S. Dividend Equity ETF', nameKo: '슈왑 미국 배당주 ETF',
      type: 'ETF', currency: 'USD', price: 28.42, yield: 3.86, dgr5: 11.6, payout: 44,
      freq: 'quarterly', months: [3, 6, 9, 12], exDate: '2026-12-11', sector: 'etf',
      fcf: 1.9, debt: 0.4, yearsGrowth: 13, adjust: 4,
      thesis: 'A rules-based basket of 100 quality dividend payers screened on yield, cash-flow and five-year dividend growth — diversification inside a single ticker.',
      thesisKo: '수익률·현금흐름·5년 배당성장으로 선별한 우량 배당주 100개 바스켓. 한 종목으로 분산 효과를 얻는 구조.',
      tags: ['quality screen', 'low fee', 'quarterly']
    },
    {
      ticker: 'JEPI', name: 'JPMorgan Equity Premium Income ETF', nameKo: 'JP모건 에퀴티 프리미엄 인컴 ETF',
      type: 'ETF', currency: 'USD', price: 57.86, yield: 7.36, dgr5: 3.2, payout: null,
      freq: 'monthly', months: null, exDate: '2027-01-02', sector: 'etf',
      fcf: 1.1, debt: 0, yearsGrowth: 6, adjust: -2,
      thesis: 'Large-cap value stocks plus sold index call options. The high monthly distribution is option income, so upside is capped and the payout is not a growing dividend in the usual sense.',
      thesisKo: '대형 가치주에 지수 콜옵션 매도를 결합. 높은 월 분배금은 옵션 프리미엄에서 나오므로 상승 여력이 제한되고, 일반적인 의미의 배당 성장주는 아님.',
      tags: ['option income', 'capped upside', 'monthly']
    },
    {
      ticker: 'JEPQ', name: 'JPMorgan Nasdaq Equity Premium Income ETF', nameKo: 'JP모건 나스닥 에퀴티 프리미엄 인컴 ETF',
      type: 'ETF', currency: 'USD', price: 57.12, yield: 9.65, dgr5: 5.4, payout: null,
      freq: 'monthly', months: null, exDate: '2027-01-02', sector: 'etf',
      fcf: 1.05, debt: 0, yearsGrowth: 4, adjust: -7,
      thesis: 'Nasdaq-100 exposure with an options overlay. Highest headline yield in this list, and the most sensitive to a volatility collapse or a tech drawdown.',
      thesisKo: '나스닥100에 옵션 오버레이를 얹은 구조. 이 목록에서 표면 수익률이 가장 높지만 변동성 급감과 기술주 하락에 가장 민감.',
      tags: ['option income', 'tech beta', 'monthly']
    },
    {
      ticker: 'O', name: 'Realty Income', nameKo: '리얼티 인컴',
      type: 'REIT', currency: 'USD', price: 56.84, yield: 5.62, dgr5: 3.4, payout: 76,
      freq: 'monthly', months: null, exDate: '2026-12-31', sector: 'reit',
      fcf: 1.5, debt: 1.9, yearsGrowth: 29, adjust: 6,
      thesis: 'Net-lease retail and industrial property with contractual rent escalators — the classic monthly dividend compounder, exposed to rates and tenant credit.',
      thesisKo: '계약상 임대료 인상이 붙은 넷리즈 소매·산업 부동산. 대표적인 월배당 복리 종목이지만 금리와 임차인 신용에 노출.',
      tags: ['monthly', 'rate-sensitive', 'REIT']
    },
    {
      ticker: 'KO', name: 'The Coca-Cola Company', nameKo: '코카콜라',
      type: 'EQ', currency: 'USD', price: 69.74, yield: 2.93, dgr5: 4.9, payout: 74,
      freq: 'quarterly', months: [3, 6, 9, 12], exDate: '2027-02-12', sector: 'staples',
      fcf: 1.7, debt: 1.9, yearsGrowth: 63, adjust: 3,
      thesis: 'Global beverage brand with pricing power and a 60-year-plus dividend record. Low yield, but one of the most predictable cash machines in the market.',
      thesisKo: '가격 결정력을 갖춘 글로벌 음료 브랜드이자 60년 넘는 배당 기록. 수익률은 낮지만 현금흐름 예측 가능성이 가장 높은 축.',
      tags: ['dividend king', 'pricing power', 'defensive']
    },
    {
      ticker: 'PG', name: 'Procter & Gamble', nameKo: '프록터 앤드 갬블',
      type: 'EQ', currency: 'USD', price: 155.60, yield: 2.71, dgr5: 5.6, payout: 62,
      freq: 'quarterly', months: [2, 5, 8, 11], exDate: '2027-01-16', sector: 'staples',
      fcf: 1.95, debt: 1.0, yearsGrowth: 69, adjust: 4,
      thesis: 'Household brands that people buy in any economy, with a conservative balance sheet and a long record of mid-single-digit dividend growth.',
      thesisKo: '경기와 무관하게 팔리는 생활용품 브랜드. 보수적 재무구조와 한 자릿수 중반 배당 성장 기록이 강점.',
      tags: ['dividend king', 'defensive', 'low beta']
    },
    {
      ticker: 'AVGO', name: 'Broadcom', nameKo: '브로드컴',
      type: 'EQ', currency: 'USD', price: 372.40, yield: 0.63, dgr5: 13.5, payout: 47,
      freq: 'quarterly', months: [3, 6, 9, 12], exDate: '2026-12-22', sector: 'semi',
      fcf: 2.6, debt: 2.9, yearsGrowth: 15, adjust: 2,
      thesis: 'AI networking and custom silicon with a capital-light model. Very low yield today, but the fastest dividend growth in the list; leverage from acquisitions is the watch item.',
      thesisKo: 'AI 네트워킹과 커스텀 실리콘의 자본 효율적 모델. 현재 수익률은 매우 낮지만 배당 성장률은 목록 최고 수준이며, 인수로 인한 레버리지가 관찰 포인트.',
      tags: ['AI exposure', 'fast DGR', 'acquisition debt']
    },
    {
      ticker: 'MSFT', name: 'Microsoft', nameKo: '마이크로소프트',
      type: 'EQ', currency: 'USD', price: 486.20, yield: 0.72, dgr5: 10.2, payout: 24,
      freq: 'quarterly', months: [2, 5, 8, 11], exDate: '2027-02-19', sector: 'tech',
      fcf: 3.1, debt: 0.35, yearsGrowth: 22, adjust: 5,
      thesis: 'Recurring enterprise software and cloud cash flow with a low payout ratio — the dividend is small today but compounds from a very strong base.',
      thesisKo: '반복적인 기업용 소프트웨어·클라우드 현금흐름과 낮은 배당성향. 현재 배당은 작지만 기반이 매우 튼튼해 복리 성장 여지가 큼.',
      tags: ['low payout', 'cash-rich', 'quality']
    },
    {
      ticker: 'JNJ', name: 'Johnson & Johnson', nameKo: '존슨 앤 존슨',
      type: 'EQ', currency: 'USD', price: 192.30, yield: 2.68, dgr5: 5.8, payout: 64,
      freq: 'quarterly', months: [3, 6, 9, 12], exDate: '2027-02-24', sector: 'health',
      fcf: 1.8, debt: 0.8, yearsGrowth: 63, adjust: 2,
      thesis: 'Pharma and medtech cash flows with a 60-year dividend record and a clean balance sheet. Litigation headlines are the recurring risk.',
      thesisKo: '제약·의료기기 현금흐름에 60년 배당 기록과 깨끗한 재무구조. 반복되는 리스크는 소송 관련 헤드라인.',
      tags: ['dividend king', 'defensive', 'litigation risk']
    },
    {
      ticker: 'VZ', name: 'Verizon Communications', nameKo: '버라이즌',
      type: 'EQ', currency: 'USD', price: 40.15, yield: 6.78, dgr5: 2.0, payout: 108,
      freq: 'quarterly', months: [2, 5, 8, 11], exDate: '2027-01-09', sector: 'telecom',
      fcf: 1.4, debt: 2.9, yearsGrowth: 19, adjust: -3,
      thesis: 'The highest yield among the large caps here, but earnings do not cover the dividend — it is financed by free cash flow and a heavily levered balance sheet.',
      thesisKo: '대형주 중 가장 높은 수익률이지만 이익으로 배당을 감당하지 못하고 잉여현금흐름과 높은 부채에 의존.',
      tags: ['high yield', 'payout > 100%', 'leverage']
    },
    {
      ticker: 'MAIN', name: 'Main Street Capital', nameKo: '메인 스트리트 캐피털',
      type: 'BDC', currency: 'USD', price: 60.90, yield: 5.82, dgr5: 5.2, payout: 72,
      freq: 'monthly', months: null, exDate: '2026-12-18', sector: 'financial',
      fcf: 1.3, debt: 1.1, yearsGrowth: 14, adjust: 3,
      thesis: 'A business development company lending to lower-middle-market firms, paying monthly with supplemental dividends. Credit quality, not the payout, is the thing to watch.',
      thesisKo: '중소기업에 대출하는 BDC로 월 배당과 추가 배당을 지급. 관찰 포인트는 배당이 아니라 신용 건전성.',
      tags: ['monthly', 'credit risk', 'BDC']
    },
    {
      ticker: '005930.KS', name: 'Samsung Electronics', nameKo: '삼성전자',
      type: 'EQ', currency: 'KRW', price: 103400, yield: 1.47, dgr5: 6.8, payout: 27,
      freq: 'quarterly', months: [1, 4, 7, 10], exDate: '2026-12-29', sector: 'tech',
      fcf: 2.2, debt: 0.25, yearsGrowth: 8, adjust: 1,
      thesis: 'Memory and foundry cycles with a net-cash balance sheet. The dividend is modest and tied to the cycle, but the payout is well covered.',
      thesisKo: '메모리·파운드리 사이클과 순현금 재무구조. 배당은 크지 않고 사이클에 연동되지만 커버리지는 충분.',
      tags: ['Korea', 'cycle', 'net cash']
    },
    {
      ticker: 'AAPL', name: 'Apple', nameKo: '애플',
      type: 'EQ', currency: 'USD', price: 271.30, yield: 0.40, dgr5: 6.2, payout: 16,
      freq: 'quarterly', months: [2, 5, 8, 11], exDate: '2027-02-09', sector: 'tech',
      fcf: 3.4, debt: 0.9, yearsGrowth: 13, adjust: 3,
      thesis: 'A tiny yield on top of enormous buybacks and free cash flow. The dividend is almost incidental to total return, but extremely well covered.',
      thesisKo: '막대한 자사주 매입과 잉여현금흐름 위에 얹힌 아주 작은 배당. 총수익 관점에서 배당 비중은 작지만 커버리지는 매우 탄탄.',
      tags: ['buybacks', 'low yield', 'cash machine']
    },
    {
      ticker: 'MO', name: 'Altria Group', nameKo: '알트리아',
      type: 'EQ', currency: 'USD', price: 58.20, yield: 7.05, dgr5: 4.4, payout: 79,
      freq: 'quarterly', months: [1, 4, 7, 10], exDate: '2026-12-23', sector: 'staples',
      fcf: 1.7, debt: 2.4, yearsGrowth: 56, adjust: -6,
      thesis: 'A very high yield funded by a shrinking tobacco business. Cash flow still covers the payout, but volume decline is a structural headwind.',
      thesisKo: '축소되는 담배 사업이 떠받치는 매우 높은 수익률. 현금흐름은 아직 배당을 감당하지만 물량 감소는 구조적 역풍.',
      tags: ['high yield', 'volume decline', 'dividend king']
    }
  ];

  /* A believable starting portfolio so a first-time visitor sees a working
     simulator without typing anything. */
  var DEFAULT_HOLDINGS = [
    { ticker: 'SCHD', shares: 140 },
    { ticker: 'O', shares: 90 },
    { ticker: 'JEPQ', shares: 55 }
  ];
  var DEFAULT_WATCHLIST = ['SCHD', 'JEPI', 'O', 'KO', 'MSFT'];

  /* ------------------------------------------------------------------ */
  /* Derived helpers                                                     */
  /* ------------------------------------------------------------------ */

  function clamp(n, lo, hi) { return Math.max(lo, Math.min(hi, n)); }

  function priceUSD(s) {
    return s.currency === 'KRW' ? s.price / FX_KRW : s.price;
  }

  function annualDPS(s) {
    return s.price * s.yield / 100;
  }

  /** Annual dividend per share in USD, for cross-currency math. */
  function annualDPSUSD(s) {
    return annualDPS(s) * (s.currency === 'KRW' ? 1 / FX_KRW : 1);
  }

  function monthsFor(s) {
    if (s.freq === 'monthly') return FREQ.monthly.months;
    if (s.months && s.months.length) return s.months.slice();
    var n = (FREQ[s.freq] || FREQ.quarterly).perYear;
    var start = 3;
    var out = [];
    for (var i = 0; i < n; i++) out.push(((start - 1 + Math.round(12 / n) * i) % 12) + 1);
    return out.sort(function (a, b) { return a - b; });
  }

  /**
   * Transparent five-factor dividend-safety model (0–100).
   * Each factor is visible in the app so the number is never a black box.
   */
  function safetyParts(s) {
    var p = s.payout;
    var payout = p == null ? 62
      : p <= 50 ? 100
      : p <= 75 ? 100 - (p - 50) / 25 * 30
      : p <= 95 ? 70 - (p - 75) / 20 * 40
      : Math.max(0, 30 - (p - 95) * 3);
    var coverage = clamp((s.fcf - 0.7) / 1.9 * 100, 0, 100);
    var growth = clamp(22 + s.dgr5 * 7.5, 0, 100);
    var longevity = clamp(s.yearsGrowth / 50 * 100, 0, 100);
    var leverage = clamp(100 - s.debt * 17, 0, 100);
    return {
      payout: Math.round(payout),
      coverage: Math.round(coverage),
      growth: Math.round(growth),
      longevity: Math.round(longevity),
      leverage: Math.round(leverage)
    };
  }

  function safetyScore(s) {
    var f = safetyParts(s);
    var raw = f.payout * 0.24 + f.coverage * 0.26 + f.growth * 0.20 +
      f.longevity * 0.14 + f.leverage * 0.16;
    return clamp(Math.round(raw + (s.adjust || 0)), 15, 97);
  }

  function safetyGrade(score) {
    if (score >= 85) return 'veryStrong';
    if (score >= 75) return 'strong';
    if (score >= 62) return 'solid';
    if (score >= 48) return 'watch';
    return 'elevated';
  }

  function sectorOf(key) {
    for (var i = 0; i < SECTORS.length; i++) if (SECTORS[i].key === key) return SECTORS[i];
    return SECTORS[SECTORS.length - 1];
  }

  /** Deterministic pseudo-random generator, used only for custom tickers. */
  function hash(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function seeded(str, index) {
    var h = hash(str + ':' + index);
    return (h % 1000) / 1000;
  }

  /**
   * Build a clearly-labelled estimated profile for a custom ticker when the
   * visitor supplies only a symbol. All fields are derived locally and the
   * UI marks the row "est.".
   */
  function buildCustomTicker(ticker, name, opts) {
    opts = opts || {};
    var base = String(ticker || '').toUpperCase();
    var y = opts.yield != null ? opts.yield : 2.2 + seeded(base, 1) * 4.8;
    var p = opts.price != null ? opts.price : 35 + seeded(base, 2) * 180;
    var dgr = opts.dgr5 != null ? opts.dgr5 : 2 + seeded(base, 3) * 9;
    var payout = opts.payout != null ? opts.payout : 45 + seeded(base, 4) * 40;
    var freqs = ['quarterly', 'quarterly', 'quarterly', 'monthly'];
    var freq = opts.freq || freqs[Math.floor(seeded(base, 5) * freqs.length)];
    var secKeys = ['staples', 'tech', 'health', 'financial', 'telecom'];
    var sector = opts.sector || secKeys[Math.floor(seeded(base, 6) * secKeys.length)];
    return {
      ticker: base,
      name: name || base + ' (custom)',
      nameKo: name || base + ' (직접 추가)',
      type: 'EQ',
      currency: 'USD',
      price: Math.round(p * 100) / 100,
      yield: Math.round(y * 100) / 100,
      dgr5: Math.round(dgr * 10) / 10,
      payout: Math.round(payout),
      freq: freq,
      months: null,
      exDate: '',
      sector: sector,
      fcf: 1.1 + seeded(base, 7) * 1.3,
      debt: 0.3 + seeded(base, 8) * 2.2,
      yearsGrowth: Math.round(4 + seeded(base, 9) * 16),
      adjust: 0,
      estimated: true,
      thesis: 'A custom ticker with locally estimated metrics. Replace the numbers with figures from the company\u2019s latest report before relying on them.',
      thesisKo: '직접 추가한 티커로, 지표는 로컬에서 추정한 값입니다. 실제로 활용하려면 최근 공시 수치로 바꿔 주세요.',
      tags: ['custom', 'estimated']
    };
  }

  global.DividendData = {
    DATA_AS_OF: DATA_AS_OF,
    FX_KRW: FX_KRW,
    DEFAULT_TAX: DEFAULT_TAX,
    TAX_RATES: TAX_RATES,
    SECTORS: SECTORS,
    FREQ: FREQ,
    STOCKS: STOCKS,
    DEFAULT_HOLDINGS: DEFAULT_HOLDINGS,
    DEFAULT_WATCHLIST: DEFAULT_WATCHLIST,
    priceUSD: priceUSD,
    annualDPS: annualDPS,
    annualDPSUSD: annualDPSUSD,
    monthsFor: monthsFor,
    safetyParts: safetyParts,
    safetyScore: safetyScore,
    safetyGrade: safetyGrade,
    sectorOf: sectorOf,
    buildCustomTicker: buildCustomTicker
  };
})(window);
