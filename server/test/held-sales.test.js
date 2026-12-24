import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";
import { openDatabase } from "../src/db.js";

async function product(request, name = "Mug", priceCents = 1250) {
    return (await request("POST", "/api/products", { name, sku: `${name}-held-${priceCents}`, priceCents, reorderLevel: 0 })).body;
}
async function held(request, name, heldOn, lines) {
    return request("POST", "/api/held-sales", { name, heldOn, lines });
}

test("creates current product lines, totals quantities and leaves stock unchanged", async (t) => {
    const request = await startApp(t);
    const item = await product(request);
    await request("POST", `/api/products/${item.id}/movements`, { type: "in", quantity: 5 });
    const created = await held(request, "Lina", "2027-01-04", [{ productId: item.id, quantity: 2 }]);
    const before = (await request("GET", "/api/stock")).body;
    assert.deepEqual(created.body, { id: created.body.id, name: "Lina", heldOn: "2027-01-04", itemCount: 2, totalCents: 2500, lines: [{ productId: item.id, name: "Mug", priceCents: 1250, quantity: 2 }] });
    await request("PATCH", `/api/products/${item.id}`, { name: "Blue mug", priceCents: 1500 });
    const listed = (await request("GET", "/api/held-sales")).body[0];
    assert.deepEqual(listed.lines, [{ productId: item.id, name: "Blue mug", priceCents: 1500, quantity: 2 }]);
    assert.equal(listed.totalCents, 3000);
    assert.equal((await request("GET", "/api/stock")).body[0].onHand, before[0].onHand);
});

test("lists oldest first and deletes held sales", async (t) => {
    const request = await startApp(t);
    assert.deepEqual((await request("GET", "/api/held-sales")).body, []);
    const item = await product(request);
    const newer = await held(request, "Mina", "2027-01-05", [{ productId: item.id, quantity: 3 }]);
    const older = await held(request, "Nia", "2027-01-04", [{ productId: item.id, quantity: 1 }]);
    assert.deepEqual((await request("GET", "/api/held-sales")).body.map(({ id, itemCount, totalCents }) => ({ id, itemCount, totalCents })), [
        { id: older.body.id, itemCount: 1, totalCents: 1250 }, { id: newer.body.id, itemCount: 3, totalCents: 3750 },
    ]);
    assert.equal((await request("DELETE", `/api/held-sales/${older.body.id}`)).status, 204);
    assert.deepEqual((await request("GET", "/api/held-sales")).body.map(({ id }) => id), [newer.body.id]);
    assert.deepEqual(await request("DELETE", `/api/held-sales/${older.body.id}`), { status: 404, body: { error: "Held sale not found" } });
});

test("validates required values, quantities and products", async (t) => {
    const request = await startApp(t);
    const item = await product(request);
    const endpoint = "/api/held-sales";
    assert.deepEqual(await request("POST", endpoint, { name: "Hold", heldOn: "2027-01-04" }), { status: 400, body: { error: "Add at least one line" } });
    assert.deepEqual(await request("POST", endpoint, { heldOn: "2027-01-04", lines: [{ productId: item.id, quantity: 1 }] }), { status: 400, body: { error: "name is required" } });
    assert.deepEqual(await request("POST", endpoint, { name: "Hold", lines: [{ productId: item.id, quantity: 1 }] }), { status: 400, body: { error: "heldOn is required" } });
    assert.deepEqual(await held(request, "Hold", "2027-01-04", [{ productId: item.id, quantity: 0 }]), { status: 400, body: { error: "quantity must be at least 1" } });
    assert.deepEqual(await held(request, "Hold", "2027-01-04", [{ productId: 999999, quantity: 1 }]), { status: 404, body: { error: "Product not found" } });
});

test("defines required schema and rolls back failed line insertion", async (t) => {
    const db = openDatabase(":memory:");
    const request = await startApp(t, { db });
    const item = await product(request);
    assert.deepEqual(db.prepare("PRAGMA table_info(held_sales)").all().map(({ name }) => name), ["id", "name", "heldOn"]);
    assert.deepEqual(db.prepare("PRAGMA table_info(held_sale_lines)").all().map(({ name }) => name), ["id", "heldSaleId", "productId", "quantity"]);
    const keys = db.prepare("PRAGMA foreign_key_list(held_sale_lines)").all();
    assert.equal(keys.find(({ from }) => from === "heldSaleId")?.table, "held_sales");
    assert.equal(keys.find(({ from }) => from === "heldSaleId")?.on_delete, "CASCADE");
    assert.equal(keys.find(({ from }) => from === "productId")?.table, "products");
    db.exec("CREATE TRIGGER fail_held_line BEFORE INSERT ON held_sale_lines BEGIN SELECT RAISE(FAIL, 'line failure'); END");
    assert.equal((await held(request, "Rollback", "2027-01-04", [{ productId: item.id, quantity: 1 }])).status, 500);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM held_sales").get().count, 0);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM held_sale_lines").get().count, 0);
});
