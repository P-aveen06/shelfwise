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
    assert.deepEqual(response.body, { id: 1, ...product, archived: false, categoryId: null, categoryName: null, picture: "box", color: "sand" });
});

test("POST and GET support product picture and color choices", async (t) => {
    const request = await startApp(t);
    const created = await postProduct(request, { ...product, picture: "cup", color: "green" });
    assert.equal(created.body.picture, "cup");
    assert.equal(created.body.color, "green");
    assert.deepEqual((await request("GET", `/api/products/${created.body.id}`)).body, created.body);

    for (const picture of ["box", "bag", "bottle", "cup", "apple", "soap", "notebook", "pen", "gift", "shirt", "plant", "candle"]) {
        assert.equal((await postProduct(request, { ...product, sku: `P-${picture}`, picture })).body.picture, picture);
    }
    for (const color of ["sand", "green", "orange", "blue", "violet", "teal", "pink", "gray"]) {
        assert.equal((await postProduct(request, { ...product, sku: `C-${color}`, color })).body.color, color);
    }
});

test("PATCH can change color without changing the picture or other fields", async (t) => {
    const request = await startApp(t);
    const created = await postProduct(request, { ...product, picture: "cup", color: "green" });
    const updated = await request("PATCH", `/api/products/${created.body.id}`, { color: "blue" });
    assert.deepEqual(updated.body, { ...created.body, color: "blue" });
});

test("invalid picture and color choices are rejected", async (t) => {
    const request = await startApp(t);
    const created = await postProduct(request);
    assert.deepEqual(await postProduct(request, { ...product, sku: "MUG-2", picture: "car" }), {
        status: 400, body: { error: "picture must be one of box, bag, bottle, cup, apple, soap, notebook, pen, gift, shirt, plant, candle" },
    });
    assert.deepEqual(await request("PATCH", `/api/products/${created.body.id}`, { color: "gold" }), {
        status: 400, body: { error: "color must be one of sand, green, orange, blue, violet, teal, pink, gray" },
    });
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

test("PATCH /api/products/:id updates supported fields and preserves omitted fields", async (t) => {
    const request = await startApp(t);
    const created = await postProduct(request);
    const id = created.body.id;

    for (const [field, value] of Object.entries({
        name: "Green mug", sku: "MUG-2", priceCents: 0, reorderLevel: 8, archived: true,
    })) {
        const response = await request("PATCH", `/api/products/${id}`, { [field]: value });
        assert.equal(response.status, 200);
        assert.equal(response.body[field], value);
        assert.equal(response.body.id, id);
    }
    assert.deepEqual((await request("GET", `/api/products/${id}`)).body, {
        id, name: "Green mug", sku: "MUG-2", priceCents: 0, reorderLevel: 8, archived: true, categoryId: null, categoryName: null, picture: "box", color: "sand",
    });
});

test("GET /api/products filters active and archived products", async (t) => {
    const request = await startApp(t);
    const active = await postProduct(request, { ...product, name: "Active" });
    const archived = await postProduct(request, { ...product, name: "Archived", sku: "MUG-2" });
    await request("PATCH", `/api/products/${archived.body.id}`, { archived: true });

    assert.deepEqual((await request("GET", "/api/products")).body.map(({ id }) => id), [active.body.id]);
    assert.deepEqual((await request("GET", "/api/products?archived=true")).body.map(({ id }) => id), [archived.body.id]);
});

test("SKU conflicts are case-insensitive and include archived products", async (t) => {
    const request = await startApp(t);
    const archived = await postProduct(request);
    await request("PATCH", `/api/products/${archived.body.id}`, { archived: true });
    const other = await postProduct(request, { ...product, sku: "MUG-2" });

    assert.deepEqual(await postProduct(request, { ...product, sku: "mug-1" }), {
        status: 409, body: { error: "SKU already in use" },
    });
    assert.deepEqual(await request("PATCH", `/api/products/${other.body.id}`, { sku: "MuG-1" }), {
        status: 409, body: { error: "SKU already in use" },
    });
    const unique = await postProduct(request, { ...product, sku: "MUG-3" });
    assert.equal(unique.status, 201);
    assert.equal((await request("PATCH", `/api/products/${other.body.id}`, { sku: "MUG-4" })).status, 200);
});

test("invalid PATCH values return errors and preserve all product data", async (t) => {
    const request = await startApp(t);
    const created = await postProduct(request);
    const before = created.body;
    for (const [body, error] of [
        [{ name: "" }, "name is required"],
        [{ archived: "yes" }, "archived must be true or false"],
        [{ priceCents: -1 }, "priceCents must be at least 0"],
        [{ reorderLevel: 1.5 }, "reorderLevel must be a whole number"],
    ]) {
        assert.deepEqual(await request("PATCH", `/api/products/${created.body.id}`, body), {
            status: 400, body: { error },
        });
        assert.deepEqual((await request("GET", `/api/products/${created.body.id}`)).body, before);
    }
});

test("PATCH /api/products/:id returns Product not found for a missing product", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("PATCH", "/api/products/999999", { name: "Missing" }), {
        status: 404, body: { error: "Product not found" },
    });
});

test("POST /api/products accepts nonnegative whole number values and rejects invalid values", async (t) => {
    const request = await startApp(t);
    const zeroes = await postProduct(request, { ...product, priceCents: 0, reorderLevel: 0 });
    assert.equal(zeroes.status, 201);
    assert.equal(zeroes.body.priceCents, 0);
    assert.equal(zeroes.body.reorderLevel, 0);
    assert.equal((await postProduct(request, { ...product, sku: "MUG-2", priceCents: 1, reorderLevel: 1 })).status, 201);

    for (const [values, error] of [
        [{ ...product, priceCents: -1 }, "priceCents must be at least 0"],
        [{ ...product, priceCents: 1.5 }, "priceCents must be a whole number"],
        [{ ...product, reorderLevel: -1 }, "reorderLevel must be at least 0"],
        [{ ...product, reorderLevel: 1.5 }, "reorderLevel must be a whole number"],
    ]) {
        assert.deepEqual(await postProduct(request, values), { status: 400, body: { error } });
    }
});
