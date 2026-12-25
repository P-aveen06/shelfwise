import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function postSupplier(request, values) {
    return request("POST", "/api/suppliers", values);
}

test("POST /api/suppliers creates suppliers with optional contact values", async (t) => {
    const request = await startApp(t);
    const created = await postSupplier(request, { name: "Kiln Works", email: "sales@example.com", phone: "555 0101" });
    assert.deepEqual(created, { status: 201, body: { id: 1, name: "Kiln Works", email: "sales@example.com", phone: "555 0101" } });
    const withoutContacts = await postSupplier(request, { name: "Pine Wharf" });
    assert.deepEqual(withoutContacts.body, { id: 2, name: "Pine Wharf", email: null, phone: null });
});

test("GET /api/suppliers lists suppliers in case-insensitive name order", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/suppliers"), { status: 200, body: [] });
    for (const name of ["zulu harbor", "Amber Orchard", "copper ridge"]) {
        assert.equal((await postSupplier(request, { name })).status, 201);
    }
    assert.deepEqual((await request("GET", "/api/suppliers")).body.map(({ name }) => name), ["Amber Orchard", "copper ridge", "zulu harbor"]);
});

test("GET /api/suppliers filters names by case-insensitive substring", async (t) => {
    const request = await startApp(t);
    for (const name of ["Copper Kiln Partners", "Fern Hill Supply"]) {
        await postSupplier(request, { name });
    }
    assert.deepEqual((await request("GET", "/api/suppliers?q=kiln")).body.map(({ name }) => name), ["Copper Kiln Partners"]);
    assert.deepEqual((await request("GET", "/api/suppliers?q=KILN")).body.map(({ name }) => name), ["Copper Kiln Partners"]);
    assert.deepEqual((await request("GET", "/api/suppliers?q=unlisted")).body, []);
});

test("PATCH /api/suppliers updates supplied fields and preserves omitted fields", async (t) => {
    const request = await startApp(t);
    const created = await postSupplier(request, { name: "Stonebridge Ceramics", email: "dispatch@stonebridge.test", phone: "555-0198" });
    const id = created.body.id;
    assert.equal((await request("PATCH", `/api/suppliers/${id}`, { name: "kiln" })).body.email, "dispatch@stonebridge.test");
    assert.deepEqual((await request("PATCH", `/api/suppliers/${id}`, { email: "orders@stonebridge.test" })).body, {
        ...created.body, name: "kiln", email: "orders@stonebridge.test",
    });
    assert.deepEqual((await request("PATCH", `/api/suppliers/${id}`, { phone: "555-0274" })).body, {
        ...created.body, name: "kiln", email: "orders@stonebridge.test", phone: "555-0274",
    });
});

test("PATCH /api/suppliers validates names, uniqueness, and missing suppliers", async (t) => {
    const request = await startApp(t);
    const first = (await postSupplier(request, { name: "Northwind Ceramic", email: "contact@northwind.test", phone: "555-0311" })).body;
    await postSupplier(request, { name: "Silverline Pottery" });
    assert.deepEqual(await request("PATCH", `/api/suppliers/${first.id}`, { name: "   " }), { status: 400, body: { error: "name is required" } });
    assert.deepEqual(await request("PATCH", `/api/suppliers/${first.id}`, { name: "Silverline Pottery" }), { status: 409, body: { error: "Supplier already exists" } });
    assert.deepEqual(await request("GET", `/api/suppliers/${first.id}`), { status: 200, body: first });
    assert.deepEqual((await request("PATCH", `/api/suppliers/${first.id}`, { name: "Northwind Ceramic" })).body, first);
    assert.deepEqual(await request("PATCH", "/api/suppliers/999999", { name: "Another Supplier" }), { status: 404, body: { error: "Supplier not found" } });
});

test("GET /api/suppliers/:id returns a supplier or Supplier not found", async (t) => {
    const request = await startApp(t);
    const created = await postSupplier(request, { name: "Mossy Wharf" });
    assert.deepEqual(await request("GET", `/api/suppliers/${created.body.id}`), { status: 200, body: created.body });
    assert.deepEqual(await request("GET", "/api/suppliers/999999"), { status: 404, body: { error: "Supplier not found" } });
});

test("supplier names and email are validated", async (t) => {
    const request = await startApp(t);
    for (const [values, error] of [
        [{}, "name is required"],
        [{ name: "   " }, "name is required"],
        [{ name: "Pine Wharf", email: "sales" }, "email must be an email address"],
    ]) {
        assert.deepEqual(await postSupplier(request, values), { status: 400, body: { error } });
    }
    assert.equal((await postSupplier(request, { name: "Valid Supplier", email: "sales@example.com" })).status, 201);
});

test("supplier names conflict without regard to case", async (t) => {
    const request = await startApp(t);
    assert.equal((await postSupplier(request, { name: "Marble Finch" })).status, 201);
    assert.deepEqual(await postSupplier(request, { name: "MARBLE FINCH" }), { status: 409, body: { error: "Supplier already exists" } });
    assert.equal((await postSupplier(request, { name: "Willow Quay" })).status, 201);
});
