import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

test("requests are counted case-insensitively and retain original details", async (t) => {
    const request = await startApp(t);
    const first = await request("POST", "/api/requests", { item: "Teapot", askedOn: "2027-01-04" });
    assert.equal(first.status, 201);
    assert.deepEqual(first.body, {
        id: 1, item: "Teapot", count: 1, firstAskedOn: "2027-01-04", lastAskedOn: "2027-01-04",
    });
    const repeated = await request("POST", "/api/requests", { item: "teapot", askedOn: "2027-01-09" });
    assert.deepEqual(repeated, {
        status: 200,
        body: { id: first.body.id, item: "Teapot", count: 2, firstAskedOn: "2027-01-04", lastAskedOn: "2027-01-09" },
    });
});

test("requests list empty and sort by count then item", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/requests"), { status: 200, body: [] });
    await request("POST", "/api/requests", { item: "Zebra pot", askedOn: "2027-01-04" });
    await request("POST", "/api/requests", { item: "Apricot cup", askedOn: "2027-01-04" });
    await request("POST", "/api/requests", { item: "Copper bell", askedOn: "2027-01-04" });
    await request("POST", "/api/requests", { item: "copper BELL", askedOn: "2027-01-09" });
    const listed = await request("GET", "/api/requests");
    assert.deepEqual(listed.body.map(({ item, count }) => ({ item, count })), [
        { item: "Copper bell", count: 2 }, { item: "Apricot cup", count: 1 }, { item: "Zebra pot", count: 1 },
    ]);
});

test("requests validate item and askedOn", async (t) => {
    const request = await startApp(t);
    for (const body of [{ askedOn: "2027-01-04" }, { item: "", askedOn: "2027-01-04" }, { item: " ", askedOn: "2027-01-04" }]) {
        assert.deepEqual(await request("POST", "/api/requests", body), { status: 400, body: { error: "item is required" } });
    }
    for (const body of [{ item: "Tin cup" }, { item: "Tin cup", askedOn: "2027-02-29" }]) {
        assert.equal((await request("POST", "/api/requests", body)).status, 400);
    }
    assert.equal((await request("POST", "/api/requests", { item: "Tin cup", askedOn: "2027-01-04" })).status, 201);
});

test("requests can be deleted and missing or invalid IDs use shared errors", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/requests", { item: "Wooden spoon", askedOn: "2027-01-04" });
    assert.deepEqual(await request("DELETE", `/api/requests/${created.body.id}`), { status: 204, body: undefined });
    assert.deepEqual(await request("DELETE", `/api/requests/${created.body.id}`), {
        status: 404, body: { error: "Request not found" },
    });
    for (const id of ["0", "nope"]) {
        assert.deepEqual(await request("DELETE", `/api/requests/${id}`), { status: 404, body: { error: "Not found" } });
    }
});
