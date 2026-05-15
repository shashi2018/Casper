"""
Long-term memory using Chroma. Stores past exchanges and surfaces
the most relevant ones as context for new queries.
"""
import os
import time
import chromadb
from chromadb.utils import embedding_functions


class Memory:
    def __init__(self, persist_dir: str | None = None):
        # CASPER_CHROMA_PATH overrides the default — used by isolated
        # test instances so a second Casper process doesn't fight the
        # production service over the same on-disk SQLite store.
        persist_dir = persist_dir or os.getenv("CASPER_CHROMA_PATH",
                                               "./data/chroma")
        self.client = chromadb.PersistentClient(path=persist_dir)
        self.collection = self.client.get_or_create_collection(
            name="conversations",
            embedding_function=embedding_functions.DefaultEmbeddingFunction(),
        )

    def remember(self, user_msg: str, assistant_msg: str, user_id: str = "default"):
        ts = int(time.time() * 1000)
        self.collection.add(
            documents=[f"User: {user_msg}\nAssistant: {assistant_msg}"],
            metadatas=[{"user_id": user_id, "timestamp": ts}],
            ids=[f"{user_id}_{ts}"],
        )

    def recall(self, query: str, user_id: str = "default", k: int = 3) -> list:
        """Return the k most-relevant past exchanges as message list."""
        try:
            results = self.collection.query(
                query_texts=[query],
                n_results=k,
                where={"user_id": user_id},
            )
        except Exception:
            return []

        messages = []
        for doc in (results.get("documents") or [[]])[0]:
            if "\nAssistant: " in doc:
                u, a = doc.split("\nAssistant: ", 1)
                messages.append({"role": "user", "content": u.replace("User: ", "")})
                messages.append({"role": "assistant", "content": a})
        return messages
