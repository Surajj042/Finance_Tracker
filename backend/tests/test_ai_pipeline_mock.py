"""End-to-end LLM-path tests against a mock OpenAI-compatible provider.

The deterministic engines have DB-free unit tests; these cover the code only
a real (or mocked) provider exercises: strict structured outputs, the repair
round, vision data-URL payloads, embeddings parsing, and the AI branches of
categorizer / ocr / chat intent+synthesis. No live credential needed — the
client is pointed at an in-process mock via httpx ASGI transport.
"""

import asyncio
import json

import pytest
from fastapi import FastAPI, Request
from httpx import ASGITransport, AsyncClient

import app.ai.client as ai_client
from app.ai import categorizer, chat, ocr
from app.ai.client import chat_structured, embed_texts, vision_structured
from app.schemas.ai import LLMCategoryChoice, ReceiptExtraction


class MockProvider:
    """Routes /chat/completions and /embeddings by inspecting the prompt."""

    def __init__(self):
        self.app = FastAPI()
        self.chat_calls: list[dict] = []
        self.embed_calls: list[dict] = []
        self.receipt_response: dict = {}
        self.category_response: dict = {}
        self.intent_response: dict = {}
        self.synthesis_text: str = "Computed answer from the model."
        self.app.post("/v1/chat/completions")(self.chat_completions)
        self.app.post("/v1/embeddings")(self.embeddings)

    async def chat_completions(self, request: Request):
        body = await request.json()
        self.chat_calls.append(body)
        prompt = json.dumps(body["messages"])
        # Route like a real provider would: by the strict schema being asked for.
        schema = (body.get("response_format") or {}).get("json_schema", {}).get("name", "")
        if "failed schema validation" in prompt:  # repair round wins over routing
            content = json.dumps({"category_name": "Dining & Drinks", "confidence": 0.8, "reasoning": "repaired"})
        elif schema == "ReceiptExtraction":
            content = json.dumps(self.receipt_response)
        elif schema == "LLMCategoryChoice":
            content = json.dumps(self.category_response)
        elif schema == "ChatIntent":
            content = json.dumps(self.intent_response)
        else:
            content = self.synthesis_text
        return {
            "id": "mock",
            "object": "chat.completion",
            "model": "mock-model",
            "choices": [
                {"index": 0, "message": {"role": "assistant", "content": content}, "finish_reason": "stop"}
            ],
        }

    async def embeddings(self, request: Request):
        body = await request.json()
        self.embed_calls.append(body)
        dim = 1536
        n = len(body["input"]) if isinstance(body["input"], list) else 1
        return {
            "object": "list", "model": body["model"],
            "data": [{"object": "embedding", "index": i, "embedding": [0.1] * dim} for i in range(n)],
        }


@pytest.fixture
def provider(monkeypatch):
    mock = MockProvider()
    client = ai_client.AsyncOpenAI(
        base_url="http://mockprovider/v1",
        api_key="mock-key",
        http_client=AsyncClient(transport=ASGITransport(app=mock.app), timeout=30),
    )
    monkeypatch.setattr(ai_client, "_CLIENT", client)
    monkeypatch.setattr(ai_client, "ai_enabled", lambda: True)
    monkeypatch.setattr(categorizer.client, "ai_enabled", lambda: True)
    monkeypatch.setattr(chat.client, "ai_enabled", lambda: True)
    monkeypatch.setattr(ocr.client, "ai_enabled", lambda: True)
    return mock


def test_chat_structured_strict_path(provider):
    provider.category_response = {"category_name": "Dining & Drinks", "confidence": 0.9, "reasoning": "coffee"}
    result = asyncio.run(
        chat_structured([{"role": "user", "content": "classify Starbucks"}], LLMCategoryChoice)
    )
    assert result.category_name == "Dining & Drinks"
    assert result.confidence == 0.9
    call = provider.chat_calls[0]
    assert call["response_format"]["type"] == "json_schema"  # strict first
    assert call["response_format"]["json_schema"]["strict"] is True


def test_chat_structured_repair_round_recovers(provider):
    # First answer violates the schema (confidence outside 0-1); the repair
    # round returns a valid payload.
    provider.category_response = {"category_name": "Food", "confidence": 5.0}
    result = asyncio.run(
        chat_structured([{"role": "user", "content": "classify X"}], LLMCategoryChoice)
    )
    assert result.category_name == "Dining & Drinks"  # from the repair response
    assert len(provider.chat_calls) == 2  # initial + repair


def test_vision_structured_sends_data_url(provider):
    provider.receipt_response = {
        "merchant_name": "Bhatbhateni", "date": "2026-11-21", "total_amount": 904.0,
        "tax_amount": 104.0, "currency": "NPR", "suggested_category": "Shopping",
        "line_items": [{"name": "PEN", "qty": 2, "price": 60.0}], "confidence_score": 0.95,
    }
    result = asyncio.run(
        vision_structured("extract", b"fake-image-bytes", "image/png", ReceiptExtraction)
    )
    assert result.merchant_name == "Bhatbhateni"
    assert result.total_amount == 904.0
    sent = json.dumps(provider.chat_calls[0])
    assert "data:image/png;base64," in sent  # image part properly formed


def test_embed_texts_parses_batch(provider):
    vectors = asyncio.run(embed_texts(["a", "b", "c"]))
    assert len(vectors) == 3 and len(vectors[0]) == 1536
    assert provider.embed_calls[0]["input"] == ["a", "b", "c"]


def test_llm_choice_resolves_against_user_categories(provider):
    provider.category_response = {"category_name": "Food", "confidence": 0.88, "reasoning": "restaurant"}
    cats = [{"id": "c1", "name": "Food", "type": "expense"}, {"id": "c2", "name": "Salary", "type": "income"}]
    result = asyncio.run(categorizer._llm_choice("Cafe Amazon", None, 25000, "expense", cats))
    assert result["categoryId"] == "c1" and result["source"] == "ai"


def test_llm_choice_never_invents_category(provider):
    provider.category_response = {"category_name": "Made Up Category", "confidence": 0.99, "reasoning": "x"}
    cats = [{"id": "c1", "name": "Food", "type": "expense"}]
    result = asyncio.run(categorizer._llm_choice("Zzq", None, 100, "expense", cats))
    assert result is None  # hallucinated name is discarded, pipeline falls back


def test_ocr_extracts_and_converts_minor_units(provider):
    provider.receipt_response = {
        "merchant_name": "Bhatbhateni", "date": "2026-11-21", "total_amount": 904.0,
        "tax_amount": 104.0, "currency": "NPR", "suggested_category": "Shopping",
        "line_items": [{"name": "PEN", "qty": 2, "price": 60.0}], "confidence_score": 0.95,
    }

    class FakeResult:
        def __init__(self, rows):
            self._rows = rows

        def all(self):
            return self._rows

        def scalar_one_or_none(self):
            return None

    class FakeSession:
        async def execute(self, _):  # categories loader
            return FakeResult([("s1", "Shopping", "expense"), ("f1", "Food", "expense")])

    draft = asyncio.run(ocr.scan_receipt(FakeSession(), "u", "image/png", b"bytes"))
    assert draft["totalAmount"] == 90400  # Python did the money math, not the LLM
    assert draft["taxAmount"] == 10400
    assert draft["suggestedCategoryId"] == "s1"
    assert draft["lineItems"][0]["price"] == 6000


def test_extract_intent_uses_structured_output(provider):
    provider.intent_response = {
        "query_type": "aggregate", "aggregation": "sum", "target": "expense",
        "category_name": None, "merchant": None, "start_date": None, "end_date": None,
        "period_hint": "last_month", "top_n": None,
    }
    intent = asyncio.run(chat._extract_intent("how much did I spend last month?", ["Food"]))
    assert intent.query_type == "aggregate"
    assert intent.period_hint == "last_month"


def test_synthesis_passes_grounded_facts(provider):
    answer = asyncio.run(
        chat._synthesis("total spent?", chat.ChatIntent(query_type="aggregate"),
                        {"aggregate": {"total": 705000, "count": 5}}, [], currency="NPR")
    )
    assert answer == "Computed answer from the model."
    sent = json.dumps(provider.chat_calls[-1])
    assert "NPR 7,050.00" in sent  # pre-formatted major units handed to the model (no LLM math!)
    assert "705000" not in sent
    assert "COMPUTED FACTS" in sent
