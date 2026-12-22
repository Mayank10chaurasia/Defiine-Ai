import json
from unittest.mock import patch

import httpx
import numpy as np
import pytest

from ATS.providers.base import ProviderAPIError
from ATS.providers.cloudflare import CloudflareEmbeddingProvider


def test_workers_ai_embeddings_in_input_order():
    def respond(request):
        assert request.url.path == f"/client/v4/accounts/{'a' * 32}/ai/v1/embeddings"
        assert request.headers["Authorization"] == "Bearer test-token"
        assert json.loads(request.content) == {
            "model": "@cf/baai/bge-m3", "input": ["first", "second"], "encoding_format": "float",
        }
        return httpx.Response(200, json={"data": [
            {"index": 1, "embedding": [0, 7]},
            {"index": 0, "embedding": [3, 4]},
        ]})

    client = httpx.Client(transport=httpx.MockTransport(respond))
    with patch("ATS.providers.cloudflare.httpx.Client", return_value=client):
        result = CloudflareEmbeddingProvider("a" * 32, "test-token").embed_texts(["first", "second"])
    np.testing.assert_allclose(result, [[0.6, 0.8], [0, 1]])


def test_workers_ai_requires_credentials_without_making_a_request():
    with patch("ATS.providers.cloudflare.httpx.Client") as client:
        with pytest.raises(ProviderAPIError, match="CLOUDFLARE_API_TOKEN"):
            CloudflareEmbeddingProvider("", "").embed_texts(["first"])
        client.assert_not_called()
