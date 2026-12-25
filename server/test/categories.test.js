import assert from "node:assert/strict";
import test from "node:test";
import { startApp, withTempFolder } from "./support.js";
import { join } from "node:path";
import { openDatabase } from "../src/db.js";
import { createApp } from "../src/app.js";

test("categories can be created and listed in name order", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/categories"), { status: 200, body: [] });
    const stationery = await request("POST", "/api/categories", { name: "Stationery" });
    const drinks = await request("POST", "/api/categories", { name: "Drinks" });
    assert.deepEqual(stationery, { status: 201, body: { id: 1, name: "Stationery" } });
    assert.deepEqual(drinks, { status: 201, body: { id: 2, name: "Drinks" } });
    assert.deepEqual((await request("GET", "/api/categories")).body, [
        { ...drinks.body, productCount: 0 }, { ...stationery.body, productCount: 0 },
    ]);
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
    assert.deepEqual((await request("GET", "/api/categories")).body, [{ id, name: "Hot drinks", productCount: 0 }]);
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

test("category counts exclude archived products and assignment can be removed", async (t) => {
    const request = await startApp(t);
    const category = await request("POST", "/api/categories", { name: "Drinks" });
    const product = await request("POST", "/api/products", {
        name: "Bottle", sku: "B-1", priceCents: 900, reorderLevel: 1, categoryId: category.body.id,
    });
    assert.equal(product.body.categoryName, "Drinks");
    assert.deepEqual((await request("GET", "/api/categories")).body, [{ ...category.body, productCount: 1 }]);
    await request("PATCH", `/api/products/${product.body.id}`, { archived: true });
    assert.deepEqual((await request("GET", "/api/categories")).body, [{ ...category.body, productCount: 0 }]);
    await request("PATCH", `/api/products/${product.body.id}`, { archived: false });
    const removed = await request("PATCH", `/api/products/${product.body.id}`, { categoryId: null });
    assert.equal(removed.body.categoryId, null);
    assert.equal(removed.body.categoryName, null);
});

test("unknown category assignments fail on create and update", async (t) => {
    const request = await startApp(t);
    const body = { name: "Bottle", sku: "B-1", priceCents: 900, reorderLevel: 1 };
    const product = await request("POST", "/api/products", body);
    for (const result of [
        await request("POST", "/api/products", { ...body, categoryId: 999 }),
        await request("PATCH", `/api/products/${product.body.id}`, { categoryId: 999 }),
    ]) {
        assert.deepEqual(result, { status: 404, body: { error: "Category not found" } });
    }
});

test("deleting a used category preserves its product without an assignment", async (t) => {
    const request = await startApp(t);
    const category = await request("POST", "/api/categories", { name: "Drinks" });
    const product = await request("POST", "/api/products", {
        name: "Bottle", sku: "B-1", priceCents: 900, reorderLevel: 1, categoryId: category.body.id,
    });
    assert.equal((await request("DELETE", `/api/categories/${category.body.id}`)).status, 204);
    const result = await request("GET", `/api/products/${product.body.id}`);
    assert.equal(result.body.name, "Bottle");
    assert.equal(result.body.categoryId, null);
    assert.equal(result.body.categoryName, null);
});

test("migration adds categoryId to an existing products table and is safe on restart", async (t) => {
    await withTempFolder(t, "category-migration-", (folder) => {
        const file = join(folder, "data.db");
        let db = openDatabase(file);
        db.exec("CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, sku TEXT NOT NULL, priceCents INTEGER NOT NULL, reorderLevel INTEGER NOT NULL, archived INTEGER NOT NULL DEFAULT 0)");
        createApp({ db, log: () => {} });
        assert.ok(db.prepare("SELECT name FROM pragma_table_info(?) WHERE name = ?").get("products", "categoryId"));
        db.close();
        db = openDatabase(file);
        assert.doesNotThrow(() => createApp({ db, log: () => {} }));
        assert.ok(db.prepare("SELECT name FROM pragma_table_info(?) WHERE name = ?").get("products", "categoryId"));
        db.close();
    });
});

test("categories can be deleted", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/categories", { name: "Drinks" });
    assert.deepEqual(await request("DELETE", `/api/categories/${created.body.id}`), { status: 204, body: undefined });
    assert.deepEqual(await request("GET", "/api/categories"), { status: 200, body: [] });
});
