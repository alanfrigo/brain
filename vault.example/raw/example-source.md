---
source_type: preprint-draft
date: 2024-06-15
---

# Hybrid Retrieval Beats Dense Alone on Long-Tail Queries (draft)

> Disclaimer — this is a fabricated source used to populate the BRAIN sample vault. Do not cite.

## Abstract

We evaluate dense retrieval, BM25, and a Reciprocal Rank Fusion (RRF) combination on a small QA benchmark. Dense retrieval wins on paraphrase-heavy queries; BM25 wins on rare-keyword queries. RRF fusion beats both rankers on every slice, with the largest improvement on out-of-vocabulary queries.

## Excerpts

> "We hypothesised that dense embeddings would degrade gracefully on rare proper nouns. We were wrong: nDCG@10 dropped 18 points relative to BM25 on the rare-noun slice."

> "RRF requires no score calibration, only rank lists. The simplest combiner — sum of `1/(60+r)` — was within noise of every more complex variant we tried."

## Notes for the BRAIN demo

This file lives under `raw/` because, in a real vault, that directory is reserved for immutable source material — clipped articles, paper PDFs, transcripts. The curated wiki notes above (e.g. an entry on the paper itself, an entity for the lead author) link back to this raw source.
