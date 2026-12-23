import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function postCustomer(request, values) {
    return request("POST", "/api/customers", values);
}

test("POST /api/customers creates customers with and without email", async (t) => {
    const request = await startApp(t);
    const created = await postCustomer(request, { name: "Meera Iyer", phone: "555 0102", email: "meera@example.com" });
    assert.equal(created.status, 201);
    assert.deepEqual(created.body, { id: 1, name: "Meera Iyer", phone: "555 0102", email: "meera@example.com" });
    assert.equal(typeof created.body.id, "number");
    assert.deepEqual(await postCustomer(request, { name: "Miriam Bose", phone: "888 0102" }), {
        status: 201, body: { id: 2, name: "Miriam Bose", phone: "888 0102", email: null },
    });
});

test("GET /api/customers lists in case-insensitive name order", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/customers"), { status: 200, body: [] });
    for (const [name, phone] of [["zulu harbor", "1"], ["Amber Orchard", "2"], ["copper ridge", "3"]]) {
        assert.equal((await postCustomer(request, { name, phone })).status, 201);
    }
    assert.deepEqual((await request("GET", "/api/customers")).body.map(({ name }) => name), ["Amber Orchard", "copper ridge", "zulu harbor"]);
});

test("GET /api/customers?q filters names and phones by case-insensitive substring", async (t) => {
    const request = await startApp(t);
    for (const customer of [
        { name: "Meera Iyer", phone: "555 0102" },
        { name: "Miriam Bose", phone: "888 0102" },
        { name: "Arun Rao", phone: "555 0199" },
    ]) await postCustomer(request, customer);
    assert.deepEqual((await request("GET", "/api/customers?q=MEE")).body.map(({ name }) => name), ["Meera Iyer"]);
    assert.deepEqual((await request("GET", "/api/customers?q=0102")).body.map(({ name }) => name), ["Meera Iyer", "Miriam Bose"]);
    assert.deepEqual((await request("GET", "/api/customers?q=missing")).body, []);
});

test("GET /api/customers/:id returns a customer or Customer not found", async (t) => {
    const request = await startApp(t);
    const created = await postCustomer(request, { name: "Meera Iyer", phone: "555 0102", email: "meera@example.com" });
    assert.deepEqual(await request("GET", `/api/customers/${created.body.id}`), { status: 200, body: created.body });
    assert.deepEqual(await request("GET", "/api/customers/999999"), { status: 404, body: { error: "Customer not found" } });
    assert.deepEqual(await request("GET", "/api/customers/not-an-id"), { status: 404, body: { error: "Not found" } });
});

test("POST /api/customers validates required name, phone, and optional email", async (t) => {
    const request = await startApp(t);
    for (const [values, error] of [
        [{}, "name is required"],
        [{ name: "   ", phone: "555 0102" }, "name is required"],
        [{ name: "Meera Iyer" }, "phone is required"],
        [{ name: "Meera Iyer", phone: "   " }, "phone is required"],
        [{ name: "Meera Iyer", phone: "555 0102", email: "meera" }, "email must be an email address"],
    ]) {
        assert.deepEqual(await postCustomer(request, values), { status: 400, body: { error } });
    }
    assert.equal((await postCustomer(request, { name: "Valid Customer", phone: "555 0102" })).status, 201);
    assert.equal((await postCustomer(request, { name: "Another Customer", phone: "555 0103", email: "a@example.com" })).status, 201);
});
