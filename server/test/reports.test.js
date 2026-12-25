import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function product(request, name, priceCents) {
    return (await request("POST", "/api/products", { name, sku: `${name}-report`, priceCents, reorderLevel: 0 })).body;
}

async function stock(request, id, quantity) {
    return request("POST", `/api/products/${id}/movements`, { type: "in", quantity, note: "Report setup" });
}

async function sale(request, id, quantity, soldOn) {
    return request("POST", "/api/sales", { soldOn, lines: [{ productId: id, quantity }] });
}

test("reports inclusive date boundaries and aggregates saved sales by product", async (t) => {
    const request = await startApp(t);
    const opening = await product(request, "Opening tea", 100);
    const closing = await product(request, "Closing tea", 250);
    await stock(request, opening.id, 2);
    await stock(request, closing.id, 1);
    await sale(request, opening.id, 2, "2027-01-01");
    await sale(request, closing.id, 1, "2027-01-31");
    assert.deepEqual((await request("GET", "/api/reports/products?from=2027-01-01&to=2027-01-31")).body, [
        { productId: closing.id, name: "Closing tea", quantity: 1, totalCents: 250 },
        { productId: opening.id, name: "Opening tea", quantity: 2, totalCents: 200 },
    ]);
});

test("aggregates sales and orders by total then name", async (t) => {
    const request = await startApp(t);
    const blue = await product(request, "Blue mug", 1250);
    const amber = await product(request, "Amber mug", 1250);
    const zinc = await product(request, "Zinc mug", 4000);
    await stock(request, blue.id, 3);
    await stock(request, amber.id, 3);
    await stock(request, zinc.id, 1);
    await sale(request, blue.id, 2, "2027-01-10");
    await sale(request, blue.id, 1, "2027-01-20");
    await sale(request, amber.id, 3, "2027-01-15");
    await sale(request, zinc.id, 1, "2027-01-15");
    assert.deepEqual((await request("GET", "/api/reports/products?from=2027-01-01&to=2027-01-31")).body, [
        { productId: zinc.id, name: "Zinc mug", quantity: 1, totalCents: 4000 },
        { productId: amber.id, name: "Amber mug", quantity: 3, totalCents: 3750 },
        { productId: blue.id, name: "Blue mug", quantity: 3, totalCents: 3750 },
    ]);
});

test("returns empty reports and omits unsold products", async (t) => {
    const request = await startApp(t);
    assert.deepEqual((await request("GET", "/api/reports/products?from=2027-01-01&to=2027-01-31")).body, []);
    await product(request, "Unsold tea", 300);
    const sold = await product(request, "Sold tea", 300);
    await stock(request, sold.id, 1);
    await sale(request, sold.id, 1, "2027-01-12");
    assert.deepEqual((await request("GET", "/api/reports/products?from=2027-01-01&to=2027-01-31")).body, [
        { productId: sold.id, name: "Sold tea", quantity: 1, totalCents: 300 },
    ]);
});

test("daily report aggregates each inclusive day and fills zero-sales dates", async (t) => {
    const request = await startApp(t);
    const item = await product(request, "Daily report tea", 100);
    await stock(request, item.id, 6);
    await sale(request, item.id, 2, "2027-01-01");
    await sale(request, item.id, 1, "2027-01-01");
    await sale(request, item.id, 3, "2027-01-03");
    assert.deepEqual((await request("GET", "/api/reports/days?from=2027-01-01&to=2027-01-03")).body, [
        { date: "2027-01-01", saleCount: 2, totalCents: 300 },
        { date: "2027-01-02", saleCount: 0, totalCents: 0 },
        { date: "2027-01-03", saleCount: 1, totalCents: 300 },
    ]);
});

test("daily report includes ordered dates across a month boundary", async (t) => {
    const request = await startApp(t);
    assert.deepEqual((await request("GET", "/api/reports/days?from=2027-01-30&to=2027-02-02")).body, [
        { date: "2027-01-30", saleCount: 0, totalCents: 0 },
        { date: "2027-01-31", saleCount: 0, totalCents: 0 },
        { date: "2027-02-01", saleCount: 0, totalCents: 0 },
        { date: "2027-02-02", saleCount: 0, totalCents: 0 },
    ]);
});

test("daily report accepts 92 days and rejects 93 days", async (t) => {
    const request = await startApp(t);
    assert.equal((await request("GET", "/api/reports/days?from=2027-01-01&to=2027-04-02")).status, 200);
    assert.deepEqual(await request("GET", "/api/reports/days?from=2027-01-01&to=2027-04-03"), {
        status: 400, body: { error: "Choose at most 92 days" },
    });
});

test("daily report validates required, valid, and ordered dates", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/reports/days?to=2027-01-03"), { status: 400, body: { error: "from is required" } });
    assert.deepEqual(await request("GET", "/api/reports/days?from=2027-01-01"), { status: 400, body: { error: "to is required" } });
    assert.equal((await request("GET", "/api/reports/days?from=2027-02-30&to=2027-03-01")).status, 400);
    assert.deepEqual(await request("GET", "/api/reports/days?from=2027-03-02&to=2027-03-01"), {
        status: 400, body: { error: "from must not be after to" },
    });
});

test("validates report date parameters", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/reports/products?to=2027-01-31"), { status: 400, body: { error: "from is required" } });
    assert.equal((await request("GET", "/api/reports/products?from=2027-02-30&to=2027-03-01")).status, 400);
    assert.deepEqual(await request("GET", "/api/reports/products?from=2027-03-02&to=2027-03-01"), { status: 400, body: { error: "from must not be after to" } });
});
