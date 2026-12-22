import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const product = { name: "Blue mug", sku: "MUG-1", priceCents: 1250, reorderLevel: 5 };

async function create(request, values = product) {
    return request("POST", "/api/products", values);
}

test("POST /api/products creates an unarchived product", async (t) => {
    const request = await startApp(t);
    const result = await create(request);
    assert.equal(result.status, 201);
    assert.equal(typeof result.body.id, "number");
    assert.deepEqual(result.body, { id: result.body.id, ...product, archived: false });
});

test("GET /api/products lists products in case-insensitive name order", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/products"), { status: 200, body: [] });
    await create(request, { ...product, name: "Zulu cabinet" });
    await create(request, { ...product, name: "apple kettle" });
    const result = await request("GET", "/api/products");
    assert.deepEqual(result.body.map(({ name }) => name), ["apple kettle", "Zulu cabinet"]);
});

test("GET /api/products/:id returns a product and reports missing products", async (t) => {
    const request = await startApp(t);
    const created = await create(request);
    assert.deepEqual(await request("GET", `/api/products/${created.body.id}`), { status: 200, body: created.body });
    assert.deepEqual(await request("GET", "/api/products/999"), { status: 404, body: { error: "Product not found" } });
});

test("POST /api/products validates name and SKU", async (t) => {
    const request = await startApp(t);
    for (const [field, value] of [["name", undefined], ["name", " "], ["sku", undefined], ["sku", " "]]) {
        const body = { ...product };
        if (value === undefined) delete body[field]; else body[field] = value;
        assert.deepEqual(await create(request, body), { status: 400, body: { error: `${field} is required` } });
    }
});

for (const field of ["priceCents", "reorderLevel"]) {
    test(`POST /api/products validates ${field}`, async (t) => {
        const request = await startApp(t);
        const cases = [
            [undefined, `${field} is required`],
            [0, null],
            [1, null],
            [-1, `${field} must be at least 0`],
            [1.5, `${field} must be a whole number`],
            ["1", `${field} must be a whole number`],
        ];
        for (const [value, error] of cases) {
            const body = { ...product };
            if (value === undefined) delete body[field]; else body[field] = value;
            const result = await create(request, body);
            if (error) assert.deepEqual(result, { status: 400, body: { error } });
            else {
                assert.equal(result.status, 201);
                assert.equal(result.body[field], value);
            }
        }
    });
}
