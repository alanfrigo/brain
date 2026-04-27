"""Hard security check: every route requires a valid internal JWT.

Health check (/healthz) is the only intentional exception.
"""

import pytest
from fastapi.testclient import TestClient


@pytest.fixture
def client():
    from src.main import app

    return TestClient(app)


PROTECTED_ROUTES: list[tuple[str, str]] = [
    ("GET", "/search?q=test"),
    ("POST", "/chat"),
    ("GET", "/pages"),
    ("GET", "/page/wiki/entities/Claude"),
    ("POST", "/admin/reindex"),
]


@pytest.mark.parametrize(("method", "path"), PROTECTED_ROUTES)
def test_no_token_returns_401(client, method, path):
    res = client.request(method, path)
    assert res.status_code == 401


@pytest.mark.parametrize(("method", "path"), PROTECTED_ROUTES)
def test_bad_token_returns_401(client, method, path):
    res = client.request(method, path, headers={"Authorization": "Bearer not.a.real.jwt"})
    assert res.status_code == 401


def test_healthz_is_open(client):
    res = client.get("/healthz")
    assert res.status_code == 200
