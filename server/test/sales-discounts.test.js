import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";
import { openDatabase } from "../src/db.js";

async function item(request, name, priceCents = 1250) {
    const product = (await request("POST", "/api/products", { name, sku: name, priceCents, reorderLevel: 0 })).body;
    await request("POST", `/api/products/${product.id}/movements`, { type: "in", quantity: 4, note: "Opening" });
    return product;
}
async function discount(request, code, kind, value, startsOn = "2027-04-17", endsOn = "2027-04-17") {
    return request("POST", "/api/discounts", { code, kind, value, startsOn, endsOn });
}

test("sales save percent and amount discounts, and retain check response", async (t) => {
    const request = await startApp(t);
    const product = await item(request, "Discounted");
    await discount(request, "SPRING", "percent", 10);
    const percent = await request("POST", "/api/sales", { soldOn: "2027-04-17", discountCode: "SPRING", lines: [{ productId: product.id, quantity: 2 }] });
    assert.deepEqual({ discountCode: percent.body.discountCode, discountCents: percent.body.discountCents, totalCents: percent.body.totalCents }, { discountCode: "SPRING", discountCents: 250, totalCents: 2250 });
    assert.deepEqual((await request("GET", `/api/sales/${percent.body.id}`)).body, { ...percent.body, id: percent.body.id, lines: percent.body.lines });
    assert.deepEqual((await request("POST", "/api/discounts/check", { code: "SPRING", totalCents: 2500, date: "2027-04-17" })).body, { code: "SPRING", discountCents: 250, payCents: 2250 });
    await discount(request, "TAKE-300", "amount", 300);
    const amount = await request("POST", "/api/sales", { soldOn: "2027-04-17", discountCode: "TAKE-300", lines: [{ productId: product.id, quantity: 1 }] });
    assert.equal(amount.body.totalCents, 950);
});

test("discount failures preserve stock and multi-line paid totals are counted once", async (t) => {
    const request = await startApp(t);
    const a = await item(request, "North");
    const b = await item(request, "South");
    await discount(request, "LATER", "amount", 100, "2027-04-18", "2027-04-19");
    for (const [code, expected] of [["UNKNOWN", { status: 404, body: { error: "Code not found" } }], ["LATER", { status: 409, body: { error: "Code is not valid on this date" } }]]) {
        assert.deepEqual(await request("POST", "/api/sales", { soldOn: "2027-04-17", discountCode: code, lines: [{ productId: a.id, quantity: 1 }] }), expected);
        assert.equal((await request("GET", `/api/products/${a.id}/movements`)).body.length, 1);
    }
    await discount(request, "TEN", "percent", 10);
    const sale = await request("POST", "/api/sales", { soldOn: "2027-04-17", discountCode: "TEN", lines: [{ productId: a.id, quantity: 1 }, { productId: b.id, quantity: 1 }] });
    assert.equal(sale.body.totalCents, 2250);
    assert.equal((await request("GET", "/api/sales")).body[0].totalCents, 2250);
    assert.deepEqual((await request("GET", "/api/sales/summary?from=2027-04-17&to=2027-04-17")).body, { saleCount: 1, itemCount: 2, totalCents: 2250 });
    assert.equal((await request("GET", "/api/reports/days?from=2027-04-17&to=2027-04-17")).body[0].totalCents, 2250);
    const noCode = await request("POST", "/api/sales", { soldOn: "2027-04-17", lines: [{ productId: a.id, quantity: 1 }] });
    assert.deepEqual([noCode.body.discountCode, noCode.body.discountCents, noCode.body.totalCents], [null, 0, 1250]);
    assert.equal((await request("GET", `/api/sales/${noCode.body.id}`)).body.discountCode, null);
});

test("routes add discount columns to a legacy sales table", async (t) => {
    const db = openDatabase(":memory:");
    db.exec("CREATE TABLE sales (id INTEGER PRIMARY KEY, soldOn TEXT NOT NULL)");
    await startApp(t, { db });
    const columns = db.prepare("SELECT name FROM pragma_table_info('sales')").all().map(({ name }) => name);
    assert.ok(columns.includes("discountCode"));
    assert.ok(columns.includes("discountCents"));
});
