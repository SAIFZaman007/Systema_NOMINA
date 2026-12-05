from tests.conftest import login

SHIFT = {
    "name": "Turno 1",
    "entry_time": "08:00",
    "exit_time": "12:00",
    "entry_time_2": "16:00",
    "exit_time_2": "20:00",
    "break_minutes": 60,
    "has_transport": True,
}


async def test_crud_and_pagination(client):
    headers = await login(client)
    created = await client.post("/api/v1/shifts", json=SHIFT, headers=headers)
    assert created.status_code == 201
    shift_id = created.json()["id"]

    assert (await client.post("/api/v1/shifts", json=SHIFT, headers=headers)).status_code == 409

    page = (await client.get("/api/v1/shifts?page_size=5", headers=headers)).json()
    assert page["total"] == 1 and page["pages"] == 1

    updated = await client.patch(f"/api/v1/shifts/{shift_id}", json={"exit_time": "13:00"}, headers=headers)
    assert updated.status_code == 200 and updated.json()["exit_time"] == "13:00:00"

    assert (await client.delete(f"/api/v1/shifts/{shift_id}", headers=headers)).status_code == 204


async def test_segment_validation(client):
    headers = await login(client)
    bad = {**SHIFT, "entry_time_2": "11:00"}
    assert (await client.post("/api/v1/shifts", json=bad, headers=headers)).status_code == 422
    half = {**SHIFT, "exit_time_2": None}
    assert (await client.post("/api/v1/shifts", json=half, headers=headers)).status_code == 422


async def test_approve_resets_on_timing_change(client):
    headers = await login(client)
    shift_id = (await client.post("/api/v1/shifts", json=SHIFT, headers=headers)).json()["id"]
    assert (await client.post("/api/v1/shifts/approve", json={"ids": [shift_id]}, headers=headers)).json() == {
        "approved": 1
    }
    updated = await client.patch(f"/api/v1/shifts/{shift_id}", json={"break_minutes": 30}, headers=headers)
    assert updated.json()["is_approved"] is False


async def test_operative_cannot_create(client):
    headers = await login(client, "op@test.com")
    assert (await client.post("/api/v1/shifts", json=SHIFT, headers=headers)).status_code == 403
    assert (await client.get("/api/v1/shifts", headers=headers)).status_code == 200


async def test_tags_filter(client):
    headers = await login(client)
    tag = (await client.post("/api/v1/tags", json={"name": "Noche"}, headers=headers)).json()
    await client.post("/api/v1/shifts", json={**SHIFT, "tag_ids": [tag["id"]]}, headers=headers)
    await client.post("/api/v1/shifts", json={**SHIFT, "name": "Turno 2"}, headers=headers)
    page = (await client.get(f"/api/v1/shifts?tag_ids={tag['id']}", headers=headers)).json()
    assert [s["name"] for s in page["items"]] == ["Turno 1"]


async def test_csv_round_trip(client):
    headers = await login(client)
    csv_body = (
        "name,entry_time,exit_time,entry_time_2,exit_time_2,break_minutes,has_transport,tags\n"
        "Turno A,08:00,12:00,,,30,si,Dia|Centro\n"
        "Bad,10:00,09:00,,,0,no,\n"
    )
    result = await client.post(
        "/api/v1/shifts/import", files={"file": ("t.csv", csv_body, "text/csv")}, headers=headers
    )
    body = result.json()
    assert body["created"] == 1 and len(body["errors"]) == 1

    exported = await client.get("/api/v1/shifts/export", headers=headers)
    assert exported.status_code == 200
    assert exported.text.lstrip("\ufeff").startswith(
        "name,entry_time,exit_time,entry_time_2,exit_time_2,break_minutes,has_transport,tags,is_approved"
    )
    assert "Turno A,08:00,12:00,,,30,si,Centro|Dia,no" in exported.text

    # Re-importing an exported file must not approve anything.
    approved = await client.post(
        "/api/v1/shifts/import",
        files={"file": ("e.csv", exported.text.replace(",no", ",si"), "text/csv")},
        headers=headers,
    )
    assert approved.json()["updated"] == 1
    page = (await client.get("/api/v1/shifts?is_approved=true", headers=headers)).json()
    assert page["total"] == 0
