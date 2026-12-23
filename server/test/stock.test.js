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

test("stock list is empty initially", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/stock"), { status: 200, body: [] });
});

test("stock list includes active products, movement totals, and low-stock filtering", async (t) => {
    const request = await startApp(t);
    const create = async (name, sku, reorderLevel) => request("POST", "/api/products", { name, sku, priceCents: 500, reorderLevel });
    const violet = (await create("Violet tea", "TEA-V", 0)).body;
    const amber = (await create("Amber tea", "TEA-A", 5)).body;
    const copper = (await create("Copper tea", "TEA-C", 2)).body;
    const above = (await create("Above count", "COUNT-A", 5)).body;
    const at = (await create("At count", "COUNT-T", 5)).body;
    const none = (await create("No movement", "COUNT-N", 1)).body;
    await request("PATCH", `/api/products/${copper.id}`, { archived: true });
    await move(request, above.id, "in", 6);
    await move(request, at.id, "in", 8);
    await move(request, at.id, "out", 3);

    const response = await request("GET", "/api/stock");
    assert.equal(response.status, 200);
    assert.deepEqual(response.body.map(({ name }) => name), ["Above count", "Amber tea", "At count", "No movement", "Violet tea"]);
    assert.deepEqual(response.body, [
        { productId: above.id, name: "Above count", sku: "COUNT-A", onHand: 6, reorderLevel: 5, low: false },
        { productId: amber.id, name: "Amber tea", sku: "TEA-A", onHand: 0, reorderLevel: 5, low: true },
        { productId: at.id, name: "At count", sku: "COUNT-T", onHand: 5, reorderLevel: 5, low: true },
        { productId: none.id, name: "No movement", sku: "COUNT-N", onHand: 0, reorderLevel: 1, low: true },
        { productId: violet.id, name: "Violet tea", sku: "TEA-V", onHand: 0, reorderLevel: 0, low: true },
    ]);
    assert.deepEqual((await request("GET", "/api/stock?low=true")).body.map(({ name }) => name), ["Amber tea", "At count", "No movement", "Violet tea"]);
    assert.deepEqual(await request("GET", "/api/stock?low=maybe"), { status: 400, body: { error: "low must be one of true, false" } });
});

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
