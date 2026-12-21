# Aura Index

[Explore the index](https://labauraindex.com/) · [Methodology](https://labauraindex.com/#methodology) · [Backtest](https://labauraindex.com/#backtest) · [CSV](docs/data/aura.csv)

Aura pairs daily online sentiment about ChatGPT, Claude, Gemini and Grok with market expectations for their labs. The first release covers June 24 through December 20, 2026, Pacific time. [Latest close](docs/data/status.json) · [Refresh runs](https://github.com/timkosters/aura-index/actions/workflows/daily.yml) · [Revisions](docs/data/revisions.json)

![Four daily Aura series over the last 30 days](docs/assets/preview.png)

## Run locally

Use Node 22+ and Python 3.10+ with time zone data. All dependencies are standard libraries. Serve the static site over HTTP.

```sh
node scripts/export.mjs
node --test
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open http://127.0.0.1:8000/ and select any chart date to see its inputs. The download icon generates a 2400 × 1260 chart of the current series, metric and range.

## Reproduce the score

The [scoring module](docs/index.mjs) runs unchanged in the client and the exporter. The [published aggregates](docs/data/daily.json) are sufficient to reproduce [daily scores](docs/data/aura.csv) and [diagnostics](docs/data/backtest.json) offline.

1. Use the [LLM Vibes](https://llmvibes.ai/research/how-llm-vibes-classifies-sentiment) daily product score, including upstream smoothing and any historical revisions. Require measured status, a valid score and at least five eligible posts.
2. Use the [Kalshi year-end Arena contract](https://kalshi.com/markets/kxllm1/best-ai-at-the-end-of-2026-arena-ai/kxllm1-26dec31) for each lab. The suffixes in product order are OAI, A, GOOG and XAI. Use percentage points. Require at least 100 reported contracts per day. Take the median YES midpoint across hourly closes at 22:00, 23:00 and the next 00:00 Pacific, requiring at least two valid observations. Average two. Exclude crossed, missing and out-of-range quotes and spreads above eight points. Keep the prices as quoted since other labs can also win.
3. Compute 0.75 × sentiment + 0.25 × price. Leave missing values blank. These weights and filters are editorial choices. The output is a descriptive proxy. Online posts overrepresent certain groups and traders forecast a specific ranking. Both inputs may reflect the same news.
4. Rank by unrounded score. A complete ranking requires all four labs. The leader tests also require a unique winner. Compare alternative weights on paired dates only. A zero-weight component can be absent. A switch requires consecutive dates. Count a seven-day hit if the current leader leads sentiment seven calendar days later. The baseline carries the current sentiment leader forward on the same dates. These overlapping periods and revised inputs limit inferences. Repeat from September 28, when the upstream source mix became more comparable.

The [original release](https://github.com/timkosters/aura-index/releases/tag/v0.1.0) contains 710 scores from 720 product-days. The 25% mix matches the next week's sentiment leader on 84 of 142 eligible dates versus 81 for sentiment alone. The September 28 window yields 56 versus 50 over 68 dates. Neither comparison establishes population-level sentiment or a reliable forecasting advantage.

## Provenance and refresh

[Collection code](scripts/snapshot.py) requests the anonymous public RPCs used by the [LLM Vibes client](https://github.com/dkships/llm-moods/tree/0a9be34dad2959fe486ae58360f4c6b372800114) and hourly Kalshi candlesticks. With authorized public client access, set VIBES_PUBLIC_ANON_KEY in your environment and run `python3 scripts/snapshot.py --through 2026-12-20` in a disposable checkout. Source revisions may change future runs. No keys are needed to serve the site.

### Daily operation

The [daily workflow](.github/workflows/daily.yml) runs at 16:23 UTC (8:23 a.m. Pacific in December) with a 20:23 UTC retry. A scheduled run skips collection only when yesterday’s report matches the live site. It checks the last seven published days plus any missing completed days. The final automatic close is December 30. The settlement guard blocks subsequent collection until the contract is reviewed. A manual workflow run retries a missed refresh. A push of reviewed code deploys the checked files without refreshing the sources.

Run `python3 -B scripts/daily.py`, then the exporter and both test suites (`node --test` and `python3 -B -m unittest discover -s tests`). The daily collector uses the upstream anonymous client configuration at a pinned commit and checks its digest. GitHub's ephemeral workflow token saves validated output and deploys Pages. The public report contains the close, sample sizes, price, score, change by component and review flags. The [chart renderer](scripts/preview.mjs) uses Chrome via CHROME_BIN or google-chrome. The release tag preserves the original chart and history.

Automatic publication requires measured daily scores with full classification coverage, valid calendar dates, four labs and valid quotes. Changes in the overlapping days are logged for eligible counts and sentiment. A previously published sentiment revision exceeding five points or a changed market input triggers manual review. A failed run leaves the prior site online. The first edition’s gaps remain visible. A leader switch, a move of five points in a day or ten in a week merits editorial review. Event annotations and X analysis remain separate from numerical publication.

[Events](docs/data/events.json) include paraphrases and original source links. An omitted type denotes an Every Vibe Check. [X examples](docs/data/reactions.json) were selected through Grok X search and matched against the original post IDs and authors. They illustrate contrasting experiences. Neither set gets a vote in Aura. [Gemini Decision 2 labels](docs/data/labels.json) apply to the summaries, with zero-based e and x indices. The view suppresses the x9 tone chip because it mischaracterizes a qualified endorsement. The Every direction check keeps positive and negative labels with scores on publication day minus one and day plus three. A flat change counts as a miss. Only four reviews qualify in the full window.

### Hourly watch

The [hourly job](.github/workflows/hourly.yml) is scheduled at minutes 11 and 47 UTC. The second check retries a missed or degraded hour. Scheduled runs skip an already healthy report for the current hour. GitHub can delay either run. The [collector](scripts/watch.py) writes a single [public JSON file](https://raw.githubusercontent.com/timkosters/aura-index/refs/heads/codex/hourly/watch.json) on the `codex/hourly` branch. The page checks this file on load and every 15 minutes while visible. It flags delays beyond two hours. A failed source check marks the run failed and publishes its status with any remaining valid observations. Published scores, the backtest and editorial labels use separate inputs.

Each provisional market observation requires a trade during the last completed hour, a matching contract and timestamp, an uncrossed bid and ask, and a spread of at most eight percentage points. Missing observations stay blank. Price changes are measured from the latest official daily market input. Market checks stop at settlement. After December 30 the hourly job continues to collect the previous Pacific day’s LLM Vibes sentiment from 8 a.m., requiring all four measured scores and complete classification. This appears separately with a date and post counts. The combined history stays pinned until a successor market is reviewed. Every’s [series page](https://every.to/vibe-check) and [global feed](https://every.to/feeds/global.xml) supply review titles, dates and links from December 20 onward. Lab names and product keywords in the title or URL can miss or misidentify the subject. Only single-lab matches add automatic timeline events. Duplicate URLs are skipped.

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
