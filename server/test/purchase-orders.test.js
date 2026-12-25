import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function supplier(request) {
    return (await request("POST", "/api/suppliers", { name: "Order Supplier" })).body;
}
async function product(request, name = "Order Product") {
    return (await request("POST", "/api/products", { name, sku: name, priceCents: 1000, reorderLevel: 0 })).body;
}
async function order(request, supplierId, lines) {
    return request("POST", "/api/purchase-orders", { supplierId, lines });
}

test("creates draft orders with one or multiple named lines and numeric submitted IDs", async (t) => {
    const request = await startApp(t);
    const vendor = await supplier(request);
    const first = await product(request);
    const second = await product(request, "Second Order Product");
    const one = await order(request, vendor.id, [{ productId: first.id, quantity: 10, costCents: 700 }]);
    assert.equal(one.status, 201);
    assert.equal(typeof one.body.id, "number");
    assert.equal(one.body.supplierId, vendor.id);
    assert.equal(one.body.supplierName, vendor.name);
    assert.equal(one.body.status, "draft");
    assert.equal(one.body.totalCents, 7000);
    assert.equal(one.body.lines[0].productId, first.id);
    assert.deepEqual(one.body.lines[0], { productId: first.id, name: first.name, quantity: 10, costCents: 700 });
    const multiple = await order(request, vendor.id, [
        { productId: first.id, quantity: 2, costCents: 300 },
        { productId: second.id, quantity: 3, costCents: 400 },
    ]);
    assert.equal(multiple.body.totalCents, 1800);
    assert.deepEqual(multiple.body.lines.map(({ productId, name, quantity, costCents }) => ({ productId, name, quantity, costCents })), [
        { productId: first.id, name: first.name, quantity: 2, costCents: 300 },
        { productId: second.id, name: second.name, quantity: 3, costCents: 400 },
    ]);
});

test("lists highest ID first and retrieves order details", async (t) => {
    const request = await startApp(t);
    assert.deepEqual((await request("GET", "/api/purchase-orders")).body, []);
    const vendor = await supplier(request);
    const item = await product(request);
    const first = await order(request, vendor.id, [{ productId: item.id, quantity: 1, costCents: 200 }]);
    const second = await order(request, vendor.id, [{ productId: item.id, quantity: 2, costCents: 300 }]);
    assert.deepEqual((await request("GET", "/api/purchase-orders")).body.map(({ id, supplierId, supplierName, status, totalCents }) => ({ id, supplierId, supplierName, status, totalCents })), [
        { id: second.body.id, supplierId: vendor.id, supplierName: vendor.name, status: "draft", totalCents: 600 },
        { id: first.body.id, supplierId: vendor.id, supplierName: vendor.name, status: "draft", totalCents: 200 },
    ]);
    assert.deepEqual((await request("GET", `/api/purchase-orders/${first.body.id}`)).body, first.body);
    assert.deepEqual(await request("GET", "/api/purchase-orders/999999"), { status: 404, body: { error: "Order not found" } });
});

test("validates lines, quantity and cost boundaries", async (t) => {
    const request = await startApp(t);
    const vendor = await supplier(request);
    const item = await product(request);
    for (const lines of [undefined, []]) {
        const body = { supplierId: vendor.id };
        if (lines !== undefined) body.lines = lines;
        assert.deepEqual(await request("POST", "/api/purchase-orders", body), { status: 400, body: { error: "Add at least one line" } });
    }
    assert.deepEqual(await order(request, vendor.id, [{ productId: item.id, quantity: 0, costCents: 1 }]), { status: 400, body: { error: "quantity must be at least 1" } });
    assert.deepEqual(await order(request, vendor.id, [{ productId: item.id, quantity: 1, costCents: -1 }]), { status: 400, body: { error: "costCents must be at least 0" } });
    const boundary = await order(request, vendor.id, [{ productId: item.id, quantity: 1, costCents: 0 }]);
    assert.equal(boundary.status, 201);
    assert.equal(boundary.body.lines[0].costCents, 0);
});

test("send and receive enforce states and record each line's stock movement", async (t) => {
    const request = await startApp(t);
    const vendor = await supplier(request);
    const first = await product(request, "Receipt Product A");
    const second = await product(request, "Receipt Product B");
    const created = await order(request, vendor.id, [
        { productId: first.id, quantity: 3, costCents: 200 },
        { productId: second.id, quantity: 4, costCents: 300 },
    ]);
    const id = created.body.id;
    assert.deepEqual(await request("POST", `/api/purchase-orders/${id}/receive`), { status: 409, body: { error: "Only a sent order can be received" } });
    assert.deepEqual((await request("GET", "/api/stock")).body.map(({ onHand }) => onHand), [0, 0]);
    assert.deepEqual(await request("POST", `/api/purchase-orders/${id}/send`), { status: 200, body: { status: "sent" } });
    assert.deepEqual(await request("POST", `/api/purchase-orders/${id}/send`), { status: 409, body: { error: "Only a draft can be sent" } });
    assert.deepEqual(await request("POST", `/api/purchase-orders/${id}/receive`), { status: 200, body: { status: "received" } });
    assert.deepEqual((await request("GET", "/api/stock")).body.map(({ onHand }) => onHand), [3, 4]);
    for (const item of [first, second]) {
        assert.deepEqual((await request("GET", `/api/products/${item.id}/movements`)).body.map(({ type, quantity, note }) => ({ type, quantity, note })), [
            { type: "in", quantity: item.id === first.id ? 3 : 4, note: `Order ${id}` },
        ]);
    }
    assert.deepEqual(await request("POST", `/api/purchase-orders/${id}/receive`), { status: 409, body: { error: "Only a sent order can be received" } });
    assert.deepEqual((await request("GET", "/api/stock")).body.map(({ onHand }) => onHand), [3, 4]);
});

test("missing orders cannot be sent or received", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("POST", "/api/purchase-orders/999999/send"), { status: 404, body: { error: "Order not found" } });
    assert.deepEqual(await request("POST", "/api/purchase-orders/999999/receive"), { status: 404, body: { error: "Order not found" } });
});

test("missing supplier or product does not persist an order", async (t) => {
    const request = await startApp(t);
    const item = await product(request);
    assert.deepEqual(await order(request, 999999, [{ productId: item.id, quantity: 1, costCents: 0 }]), { status: 404, body: { error: "Supplier not found" } });
    const vendor = await supplier(request);
    assert.deepEqual(await order(request, vendor.id, [{ productId: 999999, quantity: 1, costCents: 0 }]), { status: 404, body: { error: "Product not found" } });
    assert.deepEqual((await request("GET", "/api/purchase-orders")).body, []);
});
