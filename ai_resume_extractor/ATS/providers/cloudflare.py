"""Cloudflare Workers AI embeddings for ATS semantic matching."""

import re

import httpx
import numpy as np

from ATS.providers.base import EmbeddingProvider, ProviderAPIError


class CloudflareEmbeddingProvider(EmbeddingProvider):
    model = "@cf/baai/bge-m3"

    def __init__(self, account_id: str, api_token: str) -> None:
        self.account_id = account_id
        self.api_token = api_token

    def embed_texts(self, texts: list[str], input_type: str = "passage") -> np.ndarray:
        if not texts:
            return np.empty((0, 0), dtype=np.float32)
        if not re.fullmatch(r"[0-9a-fA-F]{32}", self.account_id) or not self.api_token:
            raise ProviderAPIError("Cloudflare embeddings require CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN.")

        url = f"https://api.cloudflare.com/client/v4/accounts/{self.account_id}/ai/v1/embeddings"
        try:
            # BGE-M3 uses the same API input for queries and passages.
            with httpx.Client(timeout=20.0) as client:
                response = client.post(
                    url,
                    headers={"Authorization": f"Bearer {self.api_token}"},
                    json={"model": self.model, "input": texts, "encoding_format": "float"},
                )
            if response.status_code != 200:
                raise ProviderAPIError(f"Cloudflare embeddings returned HTTP {response.status_code}.")

            items = sorted(response.json()["data"], key=lambda item: item["index"])
            if [item["index"] for item in items] != list(range(len(texts))):
                raise ProviderAPIError("Cloudflare returned missing or duplicate embeddings.")
            vectors = np.asarray([item["embedding"] for item in items], dtype=np.float32)
            if vectors.ndim != 2 or not vectors.shape[1] or not np.isfinite(vectors).all():
                raise ProviderAPIError("Cloudflare returned invalid embedding vectors.")
            lengths = np.linalg.norm(vectors, axis=1, keepdims=True)
            if not np.isfinite(lengths).all() or np.any(lengths == 0):
                raise ProviderAPIError("Cloudflare returned invalid embedding norms.")
            return vectors / lengths
        except httpx.HTTPError as exc:
            raise ProviderAPIError(f"Cloudflare embedding request failed ({type(exc).__name__}).") from exc
        except (KeyError, TypeError, ValueError, OverflowError) as exc:
            raise ProviderAPIError("Cloudflare returned an invalid embedding response.") from exc
