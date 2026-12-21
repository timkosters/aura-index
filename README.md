# Aura Index

[Explore the index](https://timkosters.github.io/aura-index/) · [Methodology](https://timkosters.github.io/aura-index/#methodology) · [Backtest](https://timkosters.github.io/aura-index/#backtest) · [CSV](docs/data/aura.csv)

Aura pairs daily online sentiment about ChatGPT, Claude, Gemini and Grok with market expectations for their labs. This research snapshot covers June 24 through December 20, 2026, Pacific time. Events through December 21 include two entries awaiting a completed day. Refreshes are manual.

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

The [scoring module](docs/index.mjs) runs unchanged in the client and the exporter. The [frozen aggregates](docs/data/daily.json) are sufficient to reproduce [daily scores](docs/data/aura.csv) and [diagnostics](docs/data/backtest.json) offline.

1. Use the [LLM Vibes](https://llmvibes.ai/research/how-llm-vibes-classifies-sentiment) daily product score, including upstream smoothing and any historical revisions. Require measured status, a valid score and at least five eligible posts.
2. Use the [Kalshi year-end Arena contract](https://kalshi.com/markets/kxllm1/best-ai-at-the-end-of-2026-arena-ai/kxllm1-26dec31) for each lab. The suffixes in product order are OAI, A, GOOG and XAI. Use percentage points. Require at least 100 reported contracts per day. Take the median YES midpoint across hourly closes at 22:00, 23:00 and the next 00:00 Pacific, requiring at least two valid observations. Average two. Exclude crossed, missing and out-of-range quotes and spreads above eight points. Keep the prices as quoted since other labs can also win.
3. Compute 0.75 × sentiment + 0.25 × price. Leave missing values blank. These weights and filters are editorial choices. The output is a descriptive proxy. Online posts overrepresent certain groups and traders forecast a specific ranking. Both inputs may reflect the same news.
4. Rank by unrounded score. A complete ranking requires all four labs. The leader tests also require a unique winner. Compare alternative weights on paired dates only. A zero-weight component can be absent. A switch requires consecutive dates. Count a seven-day hit if the current leader leads sentiment seven calendar days later. The baseline carries the current sentiment leader forward on the same dates. These overlapping periods and revised inputs limit inferences. Repeat from September 28, when the upstream source mix became more comparable.

The December 21 collection contains 710 scores from 720 product-days. The 25% mix matches the next week's sentiment leader on 84 of 142 eligible dates versus 81 for sentiment alone. The September 28 window yields 56 versus 50 over 68 dates. Neither comparison establishes population-level sentiment or a reliable forecasting advantage.

## Provenance and refresh

[Collection code](scripts/snapshot.py) requests the anonymous public RPCs used by the [LLM Vibes client](https://github.com/dkships/llm-moods/tree/0a9be34dad2959fe486ae58360f4c6b372800114) and hourly Kalshi candlesticks. With authorized public client access, set VIBES_PUBLIC_ANON_KEY in your environment and run `python3 scripts/snapshot.py --through 2026-12-20` in a disposable checkout. The published snapshot has already been checked against a fresh fetch. Revisions may change future runs. Inspect the diff before updating versioned data. The script stops before contract settlement. New releases need a reviewed contract, dates, case study, tests and social preview. No keys are needed to serve the site.

[Events](docs/data/events.json) include paraphrases and original source links. An omitted type denotes an Every Vibe Check. [X examples](docs/data/reactions.json) were selected through Grok X search and matched against the original post IDs and authors. They illustrate contrasting experiences. Neither set gets a vote in Aura. [Gemini Decision 2 labels](docs/data/labels.json) apply to the summaries, with zero-based e and x indices. The view suppresses the x9 tone chip because it mischaracterizes a qualified endorsement. The Every direction check keeps positive and negative labels with scores on publication day minus one and day plus three. A flat change counts as a miss. Only four reviews qualify in the full window.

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
