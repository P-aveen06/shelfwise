import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const product = { name: "Stock sample", sku: "STK-01", priceCents: 500, reorderLevel: 2 };

async function createProduct(request) {
    return request("POST", "/api/products", product);
}

async function move(request, id, type, quantity, note) {
    const body = { type, quantity };
    if (note !== undefined) body.note = note;
    return request("POST", `/api/products/${id}/movements`, body);
}

test("stock movements record balance and nullable note", async (t) => {
    const request = await startApp(t);
    const created = await createProduct(request);
    assert.deepEqual(await move(request, created.body.id, "in", 10, "First delivery"), {
        status: 201,
        body: { id: 1, productId: 1, type: "in", quantity: 10, note: "First delivery", balance: 10 },
    });
    assert.deepEqual(await move(request, created.body.id, "in", 1), {
        status: 201,
        body: { id: 2, productId: 1, type: "in", quantity: 1, note: null, balance: 11 },
    });
});

test("out movements reduce balance and excessive movement is not recorded", async (t) => {
    const request = await startApp(t);
    const created = await createProduct(request);
    const id = created.body.id;
    await move(request, id, "in", 10);
    assert.deepEqual(await move(request, id, "out", 4), {
        status: 201,
        body: { id: 2, productId: id, type: "out", quantity: 4, note: null, balance: 6 },
    });
    assert.deepEqual(await move(request, id, "out", 7), { status: 409, body: { error: "Not enough stock" } });
    assert.deepEqual((await request("GET", `/api/products/${id}/movements`)).body.map(({ id: movementId }) => movementId), [2, 1]);
});

test("movement listing is empty initially and newest first", async (t) => {
    const request = await startApp(t);
    const created = await createProduct(request);
    const id = created.body.id;
    assert.deepEqual(await request("GET", `/api/products/${id}/movements`), { status: 200, body: [] });
    await move(request, id, "in", 8, "Opening count");
    await move(request, id, "out", 3);
    assert.deepEqual((await request("GET", `/api/products/${id}/movements`)).body, [
        { id: 2, productId: id, type: "out", quantity: 3, note: null, balance: 5 },
        { id: 1, productId: id, type: "in", quantity: 8, note: "Opening count", balance: 8 },
    ]);
});

test("movement type and quantity validation", async (t) => {
    const request = await startApp(t);
    const created = await createProduct(request);
    const id = created.body.id;
    assert.deepEqual(await move(request, id, "transfer", 1), { status: 400, body: { error: "type must be one of in, out" } });
    assert.deepEqual(await move(request, id, "in", 0), { status: 400, body: { error: "quantity must be at least 1" } });
    for (const type of ["in", "out"]) assert.equal((await move(request, id, type, 1)).status, 201);
});

test("movement routes return Product not found for missing products", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/products/42/movements"), { status: 404, body: { error: "Product not found" } });
    assert.deepEqual(await move(request, 42, "in", 1), { status: 404, body: { error: "Product not found" } });
});
