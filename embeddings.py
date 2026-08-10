"""
Text-to-vector embeddings, using sentence-transformers.

No external API or account needed - the model runs entirely on your own
machine. The first time this loads, it downloads a small (~80MB) pretrained
model from Hugging Face; after that it's cached locally and works offline.

The actual similarity SEARCH lives in Postgres itself via pgvector (see
main.py) - this module's job is just turning text into a vector, both for
storing on a Service row and for embedding a live search query.
"""

import threading

_model = None
_model_lock = threading.Lock()


def get_model():
    global _model
    if _model is None:
        with _model_lock:
            if _model is None:
                from sentence_transformers import SentenceTransformer
                _model = SentenceTransformer("all-MiniLM-L6-v2")
    return _model


def compute_embedding(text: str):
    """Turn a piece of text into a 384-dimension vector (plain list of
    floats, ready to store in a pgvector column or send in a query)."""
    model = get_model()
    vector = model.encode(text, convert_to_numpy=True)
    return vector.tolist()


def service_text(name: str, category: str, description: str | None):
    """The exact text we embed for a service - keep this identical
    wherever a service's vector gets computed, so stored vectors and
    freshly-embedded ones stay comparable."""
    return f"{name}. Category: {category}. {description or ''}"


# ─────────────────────────────────────────
# Category relevance ranking (small, fixed set of 8 categories - this
# stays in-memory since these aren't stored entities, just used to
# highlight relevant filter pills on the frontend).
# ─────────────────────────────────────────

_category_cache = {"embeddings": None, "categories": None}


def rank_categories(query: str, category_descriptions: dict):
    categories = list(category_descriptions.keys())

    if _category_cache["embeddings"] is None or _category_cache["categories"] != categories:
        texts = [f"{cat}: {category_descriptions[cat]}" for cat in categories]
        model = get_model()
        _category_cache["embeddings"] = model.encode(texts, convert_to_tensor=True)
        _category_cache["categories"] = categories

    from sentence_transformers import util

    model = get_model()
    query_embedding = model.encode(query, convert_to_tensor=True)
    scores = util.cos_sim(query_embedding, _category_cache["embeddings"])[0]

    ranked = sorted(zip(categories, scores.tolist()), key=lambda pair: pair[1], reverse=True)
    return [{"category": c, "similarity": round(float(s), 3)} for c, s in ranked]