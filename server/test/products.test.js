import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const product = { name: "Blue mug", sku: "MUG-1", priceCents: 1250, reorderLevel: 5 };

async function postProduct(request, values = product) {
    return request("POST", "/api/products", values);
}

test("POST /api/products creates a product with a numeric ID and archived false", async (t) => {
    const request = await startApp(t);
    const response = await postProduct(request);

    assert.equal(response.status, 201);
    assert.equal(typeof response.body.id, "number");
    assert.deepEqual(response.body, { id: 1, ...product, archived: false });
});

test("GET /api/products lists products in case-insensitive name order", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/products"), { status: 200, body: [] });

    for (const [name, sku] of [["zebra", "Z-1"], ["ALPHA", "A-1"], ["Beta", "B-1"]]) {
        assert.equal((await postProduct(request, { ...product, name, sku })).status, 201);
    }

    const result = await request("GET", "/api/products");
    assert.deepEqual(result.body.map(({ name }) => name), ["ALPHA", "Beta", "zebra"]);
});

test("GET /api/products/:id returns a product or Product not found", async (t) => {
    const request = await startApp(t);
    const created = await postProduct(request);

    assert.deepEqual(await request("GET", `/api/products/${created.body.id}`), { status: 200, body: created.body });
    assert.deepEqual(await request("GET", "/api/products/999999"), {
        status: 404,
        body: { error: "Product not found" },
    });
});

test("POST /api/products requires nonblank name and SKU", async (t) => {
    const request = await startApp(t);

    for (const [values, error] of [
        [{ sku: product.sku, priceCents: 1250, reorderLevel: 5 }, "name is required"],
        [{ ...product, name: "   " }, "name is required"],
        [{ name: product.name, priceCents: 1250, reorderLevel: 5 }, "sku is required"],
        [{ ...product, sku: "   " }, "sku is required"],
    ]) {
        assert.deepEqual(await postProduct(request, values), { status: 400, body: { error } });
    }
});

test("POST /api/products accepts nonnegative whole number values and rejects invalid values", async (t) => {
    const request = await startApp(t);
    const zeroes = await postProduct(request, { ...product, priceCents: 0, reorderLevel: 0 });
    assert.equal(zeroes.status, 201);
    assert.equal(zeroes.body.priceCents, 0);
    assert.equal(zeroes.body.reorderLevel, 0);
    assert.equal((await postProduct(request, { ...product, priceCents: 1, reorderLevel: 1 })).status, 201);

    for (const [values, error] of [
        [{ ...product, priceCents: -1 }, "priceCents must be at least 0"],
        [{ ...product, priceCents: 1.5 }, "priceCents must be a whole number"],
        [{ ...product, reorderLevel: -1 }, "reorderLevel must be at least 0"],
        [{ ...product, reorderLevel: 1.5 }, "reorderLevel must be a whole number"],
    ]) {
        assert.deepEqual(await postProduct(request, values), { status: 400, body: { error } });
    }
});
