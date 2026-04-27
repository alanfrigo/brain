---
title: Hybrid Search
tags: [concept, retrieval]
---

# Hybrid Search

Hybrid search combines lexical and semantic retrieval to recover the strengths of both:

- **Lexical** (BM25, TF-IDF): exact-keyword matches, robust to vocabulary mismatch only when the user already knows the term.
- **Semantic** (dense embeddings): synonym- and paraphrase-tolerant, but can drift on rare keywords or proper nouns.

A common combiner is **Reciprocal Rank Fusion** (RRF), which converts each ranker's position list into a score `1 / (k + rank)` and sums across rankers. RRF avoids needing to calibrate the two score scales.

BRAIN's RAG path runs vector search against ChromaDB and BM25 against an in-memory index, then merges with RRF. See [[retrieval-augmented-generation]] for context.

Discussed in [[example-paper]].
