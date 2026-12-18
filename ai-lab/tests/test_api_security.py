from types import SimpleNamespace

import pytest
from fastapi import HTTPException

from medlink_brain.api import require_api_token


def test_api_token_missing_fails_closed(monkeypatch):
    monkeypatch.delenv("MEDLINK_API_TOKEN", raising=False)

    with pytest.raises(HTTPException) as error:
        require_api_token(SimpleNamespace(headers={}))

    assert error.value.status_code == 503


def test_api_token_rejects_missing_or_invalid_bearer(monkeypatch):
    monkeypatch.setenv("MEDLINK_API_TOKEN", "test-secret")

    with pytest.raises(HTTPException) as missing:
        require_api_token(SimpleNamespace(headers={}))
    assert missing.value.status_code == 401

    with pytest.raises(HTTPException) as invalid:
        require_api_token(SimpleNamespace(headers={"Authorization": "Bearer wrong"}))
    assert invalid.value.status_code == 401


def test_api_token_accepts_exact_bearer(monkeypatch):
    monkeypatch.setenv("MEDLINK_API_TOKEN", "test-secret")

    require_api_token(SimpleNamespace(headers={"Authorization": "Bearer test-secret"}))
