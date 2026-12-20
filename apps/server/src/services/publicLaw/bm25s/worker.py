import json
import re
import sys
import unicodedata

import bm25s


def tokenize_input(text):
    normalized = unicodedata.normalize("NFD", text.casefold()).replace("đ", "d")
    normalized = "".join(char for char in normalized if not unicodedata.combining(char))
    return re.sub(
        r"\b(dieu|khoan|diem)\s+(\d+[a-z]?|[a-z])\b",
        r"\1 \2 \1_\2",
        normalized,
    )


def build(directory, documents):
    corpus = []
    for row in documents:
        path = row["hierarchyPath"]
        headings = " | ".join(path) if isinstance(path, list) and all(
            isinstance(heading, str) for heading in path
        ) else row["title"]
        corpus.append(tokenize_input(headings + "\n\n" + row["text"]))
    tokens = bm25s.tokenize(corpus, stopwords=None, token_pattern=r"(?u)\b\w+\b", show_progress=False)
    retriever = bm25s.BM25(corpus=[{"id": row["id"]} for row in documents])
    retriever.index(tokens, show_progress=False)
    retriever.save(directory)
    return []


def search(retriever, payload):
    query = bm25s.tokenize(
        tokenize_input(payload["query"]), stopwords=None, token_pattern=r"(?u)\b\w+\b",
        show_progress=False,
    )
    if not query.ids[0]:
        return []
    matches, scores = retriever.retrieve(
        query, k=min(payload["limit"], len(retriever.corpus)), show_progress=False
    )
    return [
        {"id": match["id"], "score": float(score)}
        for match, score in zip(matches[0], scores[0])
        if score > 0
    ]


def serve(directory):
    retriever = bm25s.BM25.load(directory, load_corpus=True, mmap=True)
    print('{"ready":true}', flush=True)
    for line in sys.stdin:
        request = json.loads(line)
        result = {"id": request["id"]}
        try:
            result["hits"] = search(retriever, request)
        except Exception:
            # Requests and documents must stay out of diagnostics.
            result["error"] = True
        print(json.dumps(result, allow_nan=False), flush=True)


if __name__ == "__main__":
    action, directory = sys.argv[1:]
    if action == "serve":
        serve(directory)
    else:
        payload = json.load(sys.stdin)
        if action == "build":
            result = build(directory, payload)
        elif action == "search":
            result = search(bm25s.BM25.load(directory, load_corpus=True, mmap=True), payload)
        else:
            raise ValueError("Unknown BM25 worker operation")
        json.dump(result, sys.stdout, allow_nan=False)
