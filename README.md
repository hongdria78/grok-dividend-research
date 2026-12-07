# DividendLens AI

**Dividend research and an income simulator with a Grok analyst built in.**

Screen quality dividend payers, turn holdings into a month-by-month cash-flow chart, and let Grok stress-test the payout. No build step, no account, no server — a static web app that runs anywhere.

[![Grok API](https://img.shields.io/badge/Grok%20API-xAI-3ddc97)](https://docs.x.ai/docs/api-reference)
[![No build step](https://img.shields.io/badge/build-none%20%C2%B7%20static%20HTML%2FCSS%2FJS-f3c96b)](#run-it-locally)
[![License: MIT](https://img.shields.io/badge/license-MIT-7fb6ff)](LICENSE)
[![Bilingual](https://img.shields.io/badge/UI-English%20%2F%20%ED%95%9C%EA%B5%AD%EC%96%B4-c084fc)](#bilingual-by-design)

**▶ Live demo: <https://hongdria78.github.io/grok-dividend-research/>**

![DividendLens AI dashboard](assets/screenshot-dashboard.png)

---

## Why this exists

Most dividend tools make you choose between a spreadsheet and a brokerage app that wants your account. DividendLens AI is the research layer in between: **fourteen reference income securities, a transparent safety model, a real cash-flow simulator, and a Grok-3 second opinion** — all running in the browser with nothing to install.

It was built for the **Grok for Builders** review, so the whole flow is usable in under a minute, with or without an API key:

- **No key?** Every chart, table and calculation works, and the analyst streams a structured **demo report** generated locally from the dataset.
- **Have a key?** Paste it once and the same panel streams a real `grok-3` analysis grounded in the numbers on screen.
- **Bad key?** A clear, friendly error with a one-click switch to demo mode — never a dead end.

---

## What it does

### 1. Dividend screener and watchlist
Fourteen reference names across dividend ETFs, REITs, consumer staples, tech, telecom and a Korean large cap — SCHD, JEPI, JEPQ, O, KO, PG, AVGO, MSFT, JNJ, VZ, MAIN, Samsung Electronics (005930.KS), AAPL and MO.

- Sort by price, yield, **5-year dividend growth (5Y DGR)**, payout ratio, next ex-date, sector or the safety score.
- Search, filter by sector, or show only the watchlist.
- Star tickers into a persisted watchlist.
- Select two to four names for a side-by-side comparison with normalized bars.
- Open any row for a full breakdown: payout pressure, cash-flow coverage, dividend growth, track record, balance sheet, five-year DPS history, payment months and next ex-date.
- Add **any custom ticker**. Supply real figures, or leave fields blank to generate a clearly labelled local estimate (marked `est.`).

### 2. Monthly income and DRIP simulator
- Edit holdings by **shares or dollar amount**; every figure recalculates as you type.
- Monthly stacked bar chart of year-one cash flow, split by holding, with hover detail.
- Tax presets for **0%, 15.4% (Korea), 15%, 22% and 30%**.
- Annual gross, after-tax annual, average month and portfolio value.
- **Ten-year projection** with price growth, dividend growth and an optional DRIP toggle — chart plus a year-by-year table with 5Y/10Y milestones.
- Mixed currencies: Samsung Electronics is held in KRW and converted at an illustrative 1,380 KRW/USD for portfolio totals.

### 3. Grok dividend analyst
Choose one ticker or the whole portfolio and stream a structured review:

- **Verdict** — a safety view tied to the score and yield.
- **Payout safety** — which of the five model factors are load-bearing and which are stretched.
- **Cash flow & balance sheet** — coverage and leverage checkpoints.
- **Policy checkpoints** — ex-date, declaration and distribution history, ETF-specific caveats.
- **Sentiment checkpoints to verify** — concrete X searches and earnings-date checks, explicitly *not* presented as live data.
- **What would change this view** — the thresholds that would invalidate the thesis.

Demo reports are generated locally from the dataset and streamed token-by-token so reviewers see the exact interaction a live key produces. Live reports use `https://api.x.ai/v1/chat/completions` with `grok-3` and server-sent events, and support `grok-4` and `grok-4-fast`.

### 4. Bilingual by design
The entire interface — navigation, tables, simulator, error states and demo reports — switches between **English and Korean** with one tap, including number and date formatting. The Grok prompt asks the model to answer in the active UI language.

### 5. Two themes, one layout
A dark-first fintech dashboard with a light theme, readable tabular figures, and responsive layouts down to 390 px: the screener becomes cards, the simulator stacks, and navigation moves to a bottom bar.

---

## Screenshots

| | |
| --- | --- |
| ![Dashboard](assets/screenshot-dashboard.png) | ![Screener](assets/screenshot-screener.png) |
| **Overview** — income snapshot, watchlist, ex-dates and the monthly engine | **Screener** — sortable metrics, safety pills and comparison |
| ![Simulator](assets/screenshot-simulator.png) | ![Grok analyst](assets/screenshot-grok.png) |
| **Simulator** — monthly cash flow and ten-year DRIP projection | **Grok analyst** — structured dividend review, streamed |
| ![Mobile](assets/screenshot-mobile.png) | ![Korean](assets/screenshot-korean.png) |
| **Mobile** — 390 px layout with bottom navigation | **Korean** — instant full-UI language switch |

---

## Run it locally

There is no build step and no dependency to install. Clone or download this repository, open a terminal in the project folder, then:

```bash
python3 -m http.server 8080
```

Open <http://localhost:8080>.

> Opening `index.html` directly from the filesystem mostly works, but browsers block cross-site API calls from `file://`. Use a local server (or GitHub Pages) for the live Grok mode.

### Deploy to GitHub Pages

1. Push this folder to a public GitHub repository (files at the repository root).
2. **Settings → Pages → Build and deployment → Deploy from a branch**.
3. Choose `main` and `/ (root)`, then save.
4. The app is live at `https://hongdria78.github.io/grok-dividend-research/`.

Because every path is relative, it also drops straight into Netlify, Cloudflare Pages or any static host.

---

## Connect Grok

1. Create an API key at [console.x.ai](https://console.x.ai).
2. Open **API key** in the header (or **Analyst → Manage key**) and paste it.
3. Run **Run dividend analysis**.

The key is stored **only in this browser's `localStorage`** and sent **only** to `api.x.ai` in the `Authorization` header. There is no backend to leak it to, no analytics, and no third-party script on the page. **Remove key from this device** clears it.

### Integration details

| | |
| --- | --- |
| Endpoint | `POST https://api.x.ai/v1/chat/completions` |
| Default model | `grok-3` (`grok-4`, `grok-4-fast` selectable) |
| Streaming | `stream: true`, SSE parsed in `grok-client.js`, with a non-streaming fallback |
| Prompt | System role fixes the analyst persona and six-section format; the user message is a JSON snapshot of the selected holdings, scores and model factors |
| Output | Markdown rendered by a small, escaped renderer (headings, lists, tables, bold, links) |
| Errors | 400/401/403/404/413/429/5xx and network failures are mapped to plain-language messages, with demo-mode fallback |

Reports are grounded in the dataset below. The app does **not** claim live prices, news or X data, and the prompt forbids inventing them.

---

## Data and methodology

The dataset in [`data.js`](data.js) is an **illustrative snapshot as of 2026-12-05**, not a live quote feed. Prices, yields and payout figures are rounded to realistic values so the interface has something coherent to calculate with. Every screen labels them as sample data.

**Safety score (0–100).** A transparent five-factor model:

| Factor | Weight | What it measures |
| --- | --- | --- |
| Payout pressure | 24% | Dividend as a share of earnings / AFFO / cash flow |
| Cash-flow coverage | 26% | How many times free cash flow covers the dividend |
| Dividend growth | 20% | Five-year dividend growth rate |
| Track record | 14% | Consecutive years of dividend growth |
| Balance sheet | 16% | Net debt / EBITDA |

A small qualitative adjustment per security accounts for structure (option-income ETFs, BDCs, REIT leverage) and is recorded, with the raw inputs, in [`data.js`](data.js). The score is a model, not a rating agency opinion.

**Simulator math.**

```
annual gross   = Σ (shares × price × yield)
payment        = annual ÷ payments per year, placed in the security's payment months
after tax      = annual gross × (1 − tax rate)
DRIP (year n)  = shares += after-tax dividend ÷ price
price         *= (1 + price growth)
dividend/share *= (1 + dividend growth)
```

**Tax presets** are simplified: 15.4% is the Korean composite rate on dividend income above the threshold, 15% approximates US qualified dividends, and 22%/30% are stress cases. They ignore local surtaxes, withholding treaties and account types.

---

## Project structure

```
grok-dividend-research/
├── index.html          # single-page shell, dialogs, SVG icon sprite
├── styles.css          # design tokens, dark/light themes, responsive layout
├── data.js             # reference dataset, safety model, FX helpers
├── i18n.js             # English/Korean dictionary and t()
├── grok-client.js      # xAI chat client with SSE streaming and error mapping
├── app.js              # rendering, screener, simulator, charts, analyst, state
├── favicon.svg
├── assets/             # screenshots used in this README
├── LICENSE
└── README.md
```

No frameworks, no bundler, no runtime dependencies. Charts are hand-built SVG.

---

## Verification

Checked with headless Chromium at **1400 × 950** and **390 × 844**:

- zero console errors or page errors on load and through every flow;
- all four views render and switch, including deep links (`#screener`);
- screener search, sector filter, sorting, watchlist persistence, custom ticker, four-way comparison and detail drawer;
- simulator recalculation (shares vs amount, tax 0% and 15.4%, DRIP on/off, ten projection rows) and responsive charts;
- demo report streams to completion, renders six sections, and supports copy/download; language switch regenerates the demo report in Korean;
- invalid API key returns the mapped 401 message with a working "Continue in demo mode" path;
- no horizontal overflow at 390 px on the overview, screener or simulator.

---

## Accessibility and privacy

- Semantic headings, labelled controls, focus-visible rings, skip link, `aria-live` report region, keyboard-dismissable dialogs.
- `prefers-reduced-motion` disables chart and transition animations.
- No cookies, no analytics, no fonts or scripts from third parties.
- Visitor data (watchlist, holdings, custom tickers, preferences, optional API key) stays in `localStorage` in their own browser.

---

## Disclaimer

DividendLens AI is a demonstration project, not a brokerage or an investment adviser. Figures are an illustrative sample dataset, not live quotes. Dividends can be cut, suspended or paid in a different currency than expected. Nothing here is investment advice; verify every number with the company's filings and your own circumstances.

## License

[MIT](LICENSE)
