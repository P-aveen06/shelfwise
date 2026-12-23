import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";
import { openDatabase } from "../src/db.js";

async function product(request, name = "Notebook", priceCents = 500) {
    return (await request("POST", "/api/products", { name, sku: `${name}-${priceCents}`, priceCents, reorderLevel: 0 })).body;
}
async function stock(request, id, quantity) {
    return request("POST", `/api/products/${id}/movements`, { type: "in", quantity, note: "Opening amount" });
}
async function sale(request, lines, soldOn = "2027-01-10") {
    return request("POST", "/api/sales", { soldOn, lines });
}

test("sales snapshot prices, respond with IDs and reduce stock with exact notes", async (t) => {
    const request = await startApp(t);
    const item = await product(request);
    await stock(request, item.id, 5);
    const first = await sale(request, [{ productId: item.id, quantity: 2 }]);
    assert.equal(first.status, 201);
    assert.equal(typeof first.body.id, "number");
    assert.equal(first.body.totalCents, 1000);
    assert.equal(first.body.lines[0].productId, item.id);
    assert.equal(first.body.lines[0].name, item.name);
    await request("PATCH", `/api/products/${item.id}`, { priceCents: 800 });
    const second = await sale(request, [{ productId: item.id, quantity: 1 }]);
    assert.equal(first.body.lines[0].priceCents, 500);
    assert.equal(second.body.totalCents, 800);
    assert.deepEqual((await request("GET", `/api/products/${item.id}/movements`)).body.slice(0, 2).map(({ type, quantity, note }) => ({ type, quantity, note })), [
        { type: "out", quantity: 1, note: `Sale ${second.body.id}` },
        { type: "out", quantity: 2, note: `Sale ${first.body.id}` },
    ]);
});

test("exact stock succeeds and insufficient later line rolls back every write", async (t) => {
    const db = openDatabase(":memory:");
    const request = await startApp(t, { db });
    const first = await product(request, "First", 100);
    const second = await product(request, "Second", 200);
    await stock(request, first.id, 2);
    await stock(request, second.id, 1);
    assert.equal((await sale(request, [{ productId: first.id, quantity: 2 }])).status, 201);
    const failed = await sale(request, [{ productId: second.id, quantity: 1 }, { productId: first.id, quantity: 1 }]);
    assert.deepEqual(failed, { status: 409, body: { error: "Not enough stock" } });
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sales").get().count, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS count FROM sale_lines").get().count, 1);
    assert.equal((await request("GET", `/api/products/${second.id}/movements`)).body.length, 1);
    assert.equal((await request("GET", `/api/products/${first.id}/movements`)).body.length, 2);
});

test("validates date, lines, quantity, and product existence", async (t) => {
    const request = await startApp(t);
    const item = await product(request, "Validation", 100);
    await stock(request, item.id, 2);
    for (const body of [{ soldOn: "2027-01-10" }, { soldOn: "2027-01-10", lines: [] }]) {
        assert.deepEqual(await request("POST", "/api/sales", body), { status: 400, body: { error: "Add at least one line" } });
    }
    for (const soldOn of [undefined, ""]) {
        const body = { lines: [{ productId: item.id, quantity: 1 }] };
        if (soldOn !== undefined) body.soldOn = soldOn;
        assert.deepEqual(await request("POST", "/api/sales", body), { status: 400, body: { error: "soldOn is required" } });
    }
    assert.equal((await sale(request, [{ productId: item.id, quantity: 1 }], "2027-02-30")).status, 400);
    assert.deepEqual(await sale(request, [{ productId: item.id, quantity: 0 }]), { status: 400, body: { error: "quantity must be at least 1" } });
    assert.deepEqual(await sale(request, [{ productId: 999999, quantity: 1 }]), { status: 404, body: { error: "Product not found" } });
    assert.equal((await sale(request, [{ productId: item.id, quantity: 1 }])).status, 201);
});
