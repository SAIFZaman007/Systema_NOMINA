from tests.conftest import PASSWORD, login


async def test_login_success_sets_refresh_cookie(client):
    response = await client.post("/api/v1/auth/login", json={"email": "ADMIN@test.com", "password": PASSWORD})
    assert response.status_code == 200
    body = response.json()
    assert body["user"]["role"] == "admin"
    cookie = response.headers["set-cookie"]
    assert "sn_refresh=" in cookie and "HttpOnly" in cookie and "SameSite=strict" in cookie


async def test_login_wrong_password(client):
    response = await client.post("/api/v1/auth/login", json={"email": "admin@test.com", "password": "nope"})
    assert response.status_code == 401


async def test_me_requires_token(client):
    assert (await client.get("/api/v1/auth/me")).status_code == 401
    headers = await login(client)
    assert (await client.get("/api/v1/auth/me", headers=headers)).json()["email"] == "admin@test.com"


async def test_refresh_and_logout_revokes_tokens(client):
    headers = await login(client)
    refreshed = await client.post("/api/v1/auth/refresh")
    assert refreshed.status_code == 200
    assert (await client.post("/api/v1/auth/logout", headers=headers)).status_code == 204
    assert (await client.get("/api/v1/auth/me", headers=headers)).status_code == 401
    assert (await client.post("/api/v1/auth/refresh")).status_code == 401
