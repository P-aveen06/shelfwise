import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

test("categories can be created and listed in name order", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/categories"), { status: 200, body: [] });
    const stationery = await request("POST", "/api/categories", { name: "Stationery" });
    const drinks = await request("POST", "/api/categories", { name: "Drinks" });
    assert.deepEqual(stationery, { status: 201, body: { id: 1, name: "Stationery" } });
    assert.deepEqual(drinks, { status: 201, body: { id: 2, name: "Drinks" } });
    assert.deepEqual((await request("GET", "/api/categories")).body, [drinks.body, stationery.body]);
});

test("category names are required and limited to 30 characters", async (t) => {
    const request = await startApp(t);
    for (const body of [{}, { name: "" }, { name: "   " }]) {
        assert.deepEqual(await request("POST", "/api/categories", body), { status: 400, body: { error: "name is required" } });
    }
    assert.deepEqual(await request("POST", "/api/categories", { name: "a".repeat(31) }), {
        status: 400, body: { error: "name must be at most 30 characters" },
    });
    assert.equal((await request("POST", "/api/categories", { name: "a".repeat(30) })).status, 201);
});

test("category names are case-insensitively unique", async (t) => {
    const request = await startApp(t);
    await request("POST", "/api/categories", { name: "Drinks" });
    assert.deepEqual(await request("POST", "/api/categories", { name: "drinks" }), {
        status: 409, body: { error: "Category already exists" },
    });
});

test("categories can be updated including their own capitalization", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/categories", { name: "drinks" });
    const id = created.body.id;
    assert.deepEqual(await request("PATCH", `/api/categories/${id}`, { name: "Drinks" }), {
        status: 200, body: { id, name: "Drinks" },
    });
    assert.deepEqual(await request("PATCH", `/api/categories/${id}`, { name: "Hot drinks" }), {
        status: 200, body: { id, name: "Hot drinks" },
    });
    assert.deepEqual((await request("GET", "/api/categories")).body, [{ id, name: "Hot drinks" }]);
});

test("categories reject conflicting update and delete unknown IDs", async (t) => {
    const request = await startApp(t);
    await request("POST", "/api/categories", { name: "Drinks" });
    const stationery = await request("POST", "/api/categories", { name: "Stationery" });
    assert.deepEqual(await request("PATCH", `/api/categories/${stationery.body.id}`, { name: "drinks" }), {
        status: 409, body: { error: "Category already exists" },
    });
    assert.deepEqual(await request("PATCH", "/api/categories/999", { name: "Hot drinks" }), {
        status: 404, body: { error: "Category not found" },
    });
    assert.deepEqual(await request("DELETE", "/api/categories/999"), {
        status: 404, body: { error: "Category not found" },
    });
});

test("categories can be deleted", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/categories", { name: "Drinks" });
    assert.deepEqual(await request("DELETE", `/api/categories/${created.body.id}`), { status: 204, body: undefined });
    assert.deepEqual(await request("GET", "/api/categories"), { status: 200, body: [] });
});
