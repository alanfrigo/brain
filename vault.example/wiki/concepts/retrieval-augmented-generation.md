---
title: Retrieval-Augmented Generation
tags: [concept, rag]
---

# Retrieval-Augmented Generation

Retrieval-augmented generation (RAG) is a pattern where a language model answers questions using context fetched from an external corpus rather than relying solely on its training data. A typical pipeline:

1. Chunk the corpus and embed each chunk with a model like Voyage's `voyage-3`.
2. Store embeddings in a vector index (BRAIN uses an embedded ChromaDB).
3. At query time, embed the user's question, retrieve the top-k similar chunks, and (optionally) re-rank.
4. Stuff the retrieved passages into the prompt and let the LLM answer.

RAG is only as good as its retrieval. Pure vector search misses keyword matches; pure keyword search misses paraphrases. See [[hybrid-search]] for the standard fix.

Related: [[example-paper]] benchmarks this pipeline on a small evaluation set.
