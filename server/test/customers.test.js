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

test("customer notes can be created, listed in descending order, and deleted", async (t) => {
    const request = await startApp(t);
    const customer = await postCustomer(request, { name: "Rhea Vale", phone: "555 0141" });
    assert.equal((await request("GET", "/api/customers/1/notes")).body.length, 0);
    const first = await request("POST", "/api/customers/1/notes", { date: "2027-01-04", text: "First note" });
    assert.equal(first.status, 201);
    assert.deepEqual(first.body, { id: 1, customerId: customer.body.id, date: "2027-01-04", text: "First note" });
    await request("POST", "/api/customers/1/notes", { date: "2027-01-03", text: "Older note" });
    const latest = await request("POST", "/api/customers/1/notes", { date: "2027-01-04", text: "Latest note" });
    assert.deepEqual((await request("GET", "/api/customers/1/notes")).body.map(({ id }) => id), [latest.body.id, 1, 2]);
    assert.deepEqual(await request("DELETE", `/api/customers/1/notes/${first.body.id}`), { status: 204, body: undefined });
    assert.deepEqual(await request("DELETE", `/api/customers/1/notes/${first.body.id}`), { status: 404, body: { error: "Note not found" } });
});

test("customer notes validate text boundaries and missing customers", async (t) => {
    const request = await startApp(t);
    const missing = "/api/customers/999999/notes";
    for (const method of ["GET", "POST", "DELETE"]) {
        assert.equal((await request(method, method === "DELETE" ? `${missing}/1` : missing, method === "POST" ? { date: "2027-01-04", text: "x" } : undefined)).status, 404);
    }
    await postCustomer(request, { name: "Sol Kim", phone: "555 0144" });
    for (const [text, error] of [["   ", "text is required"], ["a".repeat(301), "text must be at most 300 characters"]]) {
        assert.deepEqual(await request("POST", "/api/customers/1/notes", { date: "2027-01-04", text }), { status: 400, body: { error } });
    }
    const boundary = await request("POST", "/api/customers/1/notes", { date: "2027-01-04", text: "a".repeat(300) });
    assert.equal(boundary.status, 201);
    assert.equal(boundary.body.text.length, 300);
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
