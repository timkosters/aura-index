# Aura Index

[Site](https://labauraindex.com/) · [Methodology](https://labauraindex.com/#methodology) · [Backtest](https://labauraindex.com/#backtest) · [Current CSV](https://labauraindex.com/api/daily.csv) · [Update status](https://labauraindex.com/api/health)

Aura is the pull a lab has when people see it setting the pace and want to try what it builds. We would expect to see people anticipating releases, recommending the product unprompted and switching tools. Version 0.3 combines user sentiment with explicit reports of using the products in developer discussions. This is a proxy for perceived pull in sampled communities. It misses much of public opinion and anticipation.

![Daily Aura scores for four labs, 30 days through December 20, 2026](docs/assets/preview.png)

## What counts

60% of the score comes from the 0–100 [LLM Vibes](https://llmvibes.ai/research/how-llm-vibes-classifies-sentiment) daily product score, including its smoothing and product-specific source weights. The sample draws from X, Reddit, Hacker News, Bluesky and App Store reviews. A person can post repeatedly. Product audiences differ. Coverage, classifiers and platform mix can change. The score cannot estimate what the general public thinks. Market prices, Every reviews and direct X examples carry zero numerical weight.

40% comes from [reported use](worker/choice.mjs) on [Hacker News](https://hn.algolia.com/api). We search comments using six terms with typos and prefix expansion disabled. Claude, Gemini and Grok stand for their labs. ChatGPT, GPT and Codex map to OpenAI. We count first-person statements of use, payment or reliance, with a separate rule for explicit preferences and switches. A comment matching that preference rule never supplies a use report. This can still overlap with the HN sample in LLM Vibes. Developers are overrepresented. Tool names, language patterns, unavailable comments, aliases and jokes all affect coverage.

1. Count a maximum of one report per lab, author and Pacific day. Keep the first by time then ID. Count identical cleaned text once per lab per day. Cap each thread at three reports per lab per day. Sum these counts over 14 days including the close. The same author can count on multiple days and for different labs.
2. Require complete search results for all six queries, at least five nonempty responses, 30 scanned comments each day and 20 counted reports across the window. Reject truncated responses and split overflowing time ranges. Retry missing days. If one day stays incomplete, resume after 14 complete days without filling the gap.
3. For a lab with n reports out of N, use = 100 × sqrt((n + 5) / (N + 20)). Adding five per lab pulls small samples toward an even share. A 25% share scores 50. A competing lab can affect this component. Sentiment uses the published product score without scaling it against competitors.
4. Aura = 0.60 × sentiment + 0.40 × use. Round once to one decimal. Ranks and 1, 7 and 30-day changes use these closes. The chart includes the initial close so 7D spans seven daily changes. Point attribution assigns the rounding remainder to use.

We questioned Google’s high tone score before choosing this design. Every lab follows the same rule. We explored 7, 14 and 28-day windows and alternatives including 20%, 30%, 40% and 50% use on June to October data. The choice of 14 days and 40% balances sample size and responsiveness while retaining a majority weight for sentiment. These are judgments, with no claim that 40% is optimal.

## Replay and data

[Live inputs](https://labauraindex.com/api/index) supply both arrays to [measure](docs/index.mjs). To replay the frozen edition run `node --test tests/choice.test.mjs`. [Counts](docs/data/use.json) include the days needed before the first close. Run `node scripts/use.mjs 2026-12-21 2026-12-21` to collect one day or omit both dates to rerun the June 10 to December 21 archive. The original backfill batched adjacent dates and partitioned large responses. The script uses single Pacific days. Search results can be edited or removed after collection. We publish aggregates only.

For each Saturday from October 31 to December 12 inclusive, compare each lab pair with unequal capped preference counts over the next seven days. The separate direction check compares each change in weekly level with the change in the following weekly count, dropping unchanged target counts. A tied prediction earns zero. Of 38 preference reports over seven weeks, the resulting 30 comparisons gave Aura 23 matches, tone 13, use 24 and a fixed order from June 10 to October 31 use totals 25. Aura matched 7 of 14 changes. Weekly comparisons share authors, labs and inputs. This small retrospective check cannot establish forecasting skill or validate population sentiment. The [interactive replay](https://labauraindex.com/#backtest) shows sensitivity to the weights. The original market backtest remains available separately.

## Publication rules

- Rank on published Aura. Require measured status and at least five eligible posts. New daily inputs also require complete classification and no queued or failed posts. Compare with seven calendar days earlier. Show absolute one-day moves of at least five points.
- The archive begins June 24, 2026. [Frozen release inputs](docs/data/daily.json) through December 20 include revisions. Live closes append to [daily inputs](https://labauraindex.com/api/index) and stay frozen after collection. Missing observations appear as gaps. Tied scores share a rank, and leader tests require a unique winner.
- Daily bars connect adjacent closes. Weekly candles use the first, highest, lowest and last daily values from seven complete Monday to Sunday observations. Only Kalshi has actual intraday trades. [Trade candles](docs/data/candles.json) require every Pacific hour and at least one trade. [Generator](scripts/candles.mjs) takes a directory of Kalshi hourly responses named OAI.json, A.json, GOOG.json and XAI.json.
- [Events](docs/data/events.json) link to publication dates. Every’s series and RSS feed supply new Vibe Checks. Single-lab keyword matches add annotations. They may miss or misidentify subjects. [X examples](docs/data/reactions.json) came from Grok searches and were checked against IDs and authors. [Gemini Decision 2 labels](docs/data/labels.json) apply to summaries. The interface hides x9’s misleading polarity label. The Every test compares the original score one day before and three days after publication. Only four signed examples qualify and two match.

## Behind the score

The [sample panel](docs/evidence.mjs) shows the two point contributions and compares the sentiment component with the latest available provisional tone for the current Pacific day. The [hourly collector](worker/collect.mjs) also reads public counts from get_source_breakdown over the most recent 30 days. Those shares describe the sample. They cannot recover the exact weights of any one day's score. Only completed days enter rankings, alerts and backtests.

For example, LLM Vibes returned 73 for Gemini on December 20, 2026 with 58 eligible posts out of 63. Its [scoring function](https://github.com/dkships/llm-moods/blob/0a9be34dad2959fe486ae58360f4c6b372800114/supabase/functions/_shared/vibes-scoring.ts) uses a product-specific source mix over the preceding 28 days, estimates each platform’s tone using its baseline at the weight of five observations, then blends that adjusted daily reading with the previous close. For samples of at least ten, the split is 70% current and 30% previous. The public history API omits the per-source weights and intermediate scores. Product reactions can diverge from reputation because the classifier filters out much industry news and speculation.

## What markets measure

[Market filter](worker/markets.mjs) · [Live books and exclusions](https://labauraindex.com/api/watch) · [Last 168 recorded forecast hours](https://labauraindex.com/api/forecasts)

We search Polymarket for “best AI”, “best AI agent”, “best AI coding” and “Vals”, up to 50 events per query, and deduplicate open events by slug. A listed outcome is one answer to a question. Hundreds of outcomes may describe just a few benchmark races. Search ranking can omit relevant markets.

1. Match first-place contracts by slug and rule text against Text Arena, Agent Arena, Code Arena WebDev, LiveBench Coding, Vals Index, Vals RSI or Vals Science. Map SpaceXAI to xAI. Grouping is approximate. Rules, tiebreakers and lab vs model rankings can differ even on the same benchmark.
2. Require $100 of event volume over 24 hours, $5,000 of event liquidity, four distinct active lab outcomes, and two-sided books strictly inside 0–100¢ with spreads of 12¢ or less. Event liquidity can mask sparse trading in an individual outcome. Partial quotes appear separately. Kalshi’s [year-end contract](https://kalshi.com/markets/kxllm1/best-ai-at-the-end-of-2026-arena-ai/kxllm1-26dec31) requires a trade during the last completed hour and an uncrossed spread of at most 8¢.
3. Keep 7–60 days to close. Pick the date closest to 30 days per family, using noon at UTC−5 as the date anchor, earlier on a tie. Take the median of matching venue midpoints for that date. Average the families equally if all searches succeed and three or more families qualify. Other labs can win. Prices remain unnormalized.
4. A YES contract pays $1 on a win and $0 otherwise. Midpoints are indicative. The mean across contests has no single payout. The thresholds are design choices. Different questions can share the same underlying information. Check the selected contracts before comparing dates. Forecast observations begin with v0.2 and have no retrospective performance claim.

## Original blend and validation

The [v0.1 release](https://github.com/timkosters/aura-index/releases/tag/v0.1.0) contains 710 original scores across 720 product-days. Its 75% tone and 25% Kalshi formula remains an explicit comparison through December 30, 2026. Use the median YES midpoint across 22:00, 23:00 and the next 00:00 Pacific, with at least two valid observations, averaging two. Discard crossed books, spreads above 8¢, and days below 100 contracts.

[Scoring and backtest code](docs/index.mjs) · [Original diagnostics](docs/data/backtest.json). The old mix picked the tone leader seven days later on 84 of 142 dates, versus 81 for carrying the current leader forward. Split by starting weekday and the mix leads in four splits, ties one and trails in two. Future and present tone come from the same source. Windows overlap, upstream scores are smoothed and revised, and the result cannot establish independent predictive accuracy. The backtest also compares source coverage under minimum post counts and alternative weights, including a window from September 28 when source weights became more comparable.

## Run and maintain

Use Node 22.12+ and Python 3.10+ with time zone data. The static preview reads the live public Worker, falling back to the bundled daily snapshot when offline.

```sh
node --test tests/*.test.mjs
python3 -B -m unittest discover -s tests
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

The [Cloudflare Worker](worker/main.mjs) serves the site and read-only API. One scheduled writer keeps the series in a SQLite Durable Object. Every 15 minutes it checks for missing work. [Collection](worker/collect.mjs) refreshes hourly markets and reviews, retries degraded checks and begins collecting use at 6 a.m. Pacific and requests the prior day’s sentiment from 8 a.m. It reads anonymous public client configuration at a [pinned revision](https://github.com/dkships/llm-moods/tree/0a9be34dad2959fe486ae58360f4c6b372800114) after verifying its digest. Changes to upstream access or schemas may need maintenance. Daily closes wait for all four products and the complete use window. When a later complete date proves recovery, earlier missing readings remain gaps. The legacy contract can expire without stopping Aura.

Build with `npm ci` and `npm run build`. Inspect with `node_modules/.bin/cf deploy --prebuilt --dry-run`. Deploy with `npm run deploy` only in the target Cloudflare account. For a fork, change the Worker name and public API origin first. GitHub Pages mirrors static files on code changes. Neither data collection nor the site’s API depends on GitHub Actions schedules. Original Python collection scripts and the original CSV, status and backtest under docs/data describe the release archive.

## December 18 case study

A separate, bounded X search tests whether talk of Anthropic's pretraining policy extended beyond a handful of posters. [Aggregate results](docs/data/breadth.json) include the actual post windows and prompts. Search results can change. The raw posts and account IDs stay out of the repository.

Using Bird 0.8.0, request up to 100 results for each D in 17, 18, 19, replacing N with D + 1. Save the JSON arrays as day17.json, day18.json and day19.json outside the repo.

```text
(Anthropic OR Claude) (pretraining OR "pre-training" OR "pre training") lang:en -filter:retweets since:2026-12-D until:2026-12-N
```

Each request returned 40 posts. The actual timestamps fell later than the search date parameters. [The filter](scripts/breadth.py) checks timestamps against post IDs, restricts to December 18–20 Pacific, requires both term groups in the text, strips links and mentions, lowercases and collapses whitespace, then keeps at most one recent distinct text per account. Run `python3 scripts/breadth.py /path/to/sample` to prepare the two prompt maps and inputs. For an authorized replication, classify posts.txt against stance.json and reversed.txt against strict.json with Gemini Decision 2. Save the two JSON responses with model, dryRun and answers fields as classified.json and strict-out.json and run the script again. Model and search variation are expected.

Both passes used the same model. Differences conflate order and rubric changes. Agreement can include shared errors. These limited evening samples cannot establish the distribution of opinion across X, the prevalence of bots or the cause of a change in Aura.

## License

Original code and methodology are MIT licensed. Third-party data, trademarks and linked material remain subject to their respective terms. [Geist](docs/assets/geist-license.txt) and [LobeHub icons](docs/assets/icons-license.txt) retain their own licenses. The project is independent of the labs and sources.
