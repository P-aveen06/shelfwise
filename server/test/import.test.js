import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const valid = "Blue mug,MUG-1,12.50,5";

test("preview parses valid rows, trims values, skips blank lines and preserves line numbers", async (t) => {
    const request = await startApp(t);
    assert.deepEqual((await request("POST", "/api/product-import/preview", { text: valid })).body, {
        rows: [{ line: 1, name: "Blue mug", sku: "MUG-1", priceCents: 1250, reorderLevel: 5, problem: null }],
    });
    assert.deepEqual((await request("POST", "/api/product-import/preview", { text: "\n  Blue mug , MUG-1 , 12.50 , 5  \n\n" })).body.rows, [
        { line: 2, name: "Blue mug", sku: "MUG-1", priceCents: 1250, reorderLevel: 5, problem: null },
    ]);
    for (const text of ["", " \n \t "]) {
        assert.deepEqual(await request("POST", "/api/product-import/preview", { text }), { status: 400, body: { error: "text is required" } });
        assert.deepEqual(await request("POST", "/api/product-import", { text }), { status: 400, body: { error: "text is required" } });
    }
});

test("preview reports row shape, presence, numeric and boundary problems", async (t) => {
    const request = await startApp(t);
    const text = [
        "Blue mug,MUG-1,12.50", "Blue mug,MUG-1,12.50,5,5", ",MUG-1,12.50,5", "Blue mug,,12.50,5",
        "Blue mug,MUG-1,Price is not a number,5", "Blue mug,MUG-1,-0.01,5", "Blue mug,MUG-1,1.005,5",
        "Blue mug,MUG-1,12.50,1.5", "Blue mug,MUG-1,12.50,-1", "Blue mug,MUG-1,12.50,",
        "Good,SKU-2,0,0", "Another,MUG-1,12.50,5",
    ].join("\n");
    const response = await request("POST", "/api/product-import/preview", { text });
    assert.deepEqual(response.body.rows.map(({ problem }) => problem), [
        "Needs 4 values", "Needs 4 values", "Name is missing", "SKU is missing", "Price is not a number",
        "Price is not a number", "Price is not a number", "Reorder level is not a whole number",
        "Reorder level is not a whole number", "Reorder level is not a whole number", null, null,
    ]);
    assert.deepEqual(Object.keys(response.body.rows[4]), ["line", "problem"]);
});

test("preview rejects database and within-import duplicate SKUs case-insensitively without saving", async (t) => {
    const request = await startApp(t);
    assert.equal((await request("POST", "/api/products", { name: "Existing", sku: "OLD-1", priceCents: 1, reorderLevel: 0 })).status, 201);
    const response = await request("POST", "/api/product-import/preview", { text: "A,NEW-1,1,2\nB,new-1,2,3\nC,old-1,3,4\nD,OTHER,4,5" });
    assert.deepEqual(response.body.rows.map((row) => row.problem), [null, "SKU already in use", "SKU already in use", null]);
    assert.deepEqual((await request("GET", "/api/products")).body.map(({ sku }) => sku), ["OLD-1"]);
});

test("save adds only good rows and returns the same parsed rows as preview", async (t) => {
    const request = await startApp(t);
    const text = "Blue mug,MUG-1,12.50,5\nBad row";
    const preview = await request("POST", "/api/product-import/preview", { text });
    const saved = await request("POST", "/api/product-import", { text });
    assert.deepEqual(saved.body, { addedCount: 1, skippedCount: 1, rows: preview.body.rows });
    assert.deepEqual((await request("GET", "/api/products")).body.map(({ name, sku, archived }) => ({ name, sku, archived })), [
        { name: "Blue mug", sku: "MUG-1", archived: false },
    ]);
});

test("repeated import skips the SKU added by the first import", async (t) => {
    const request = await startApp(t);
    assert.equal((await request("POST", "/api/product-import", { text: valid })).body.addedCount, 1);
    assert.deepEqual((await request("POST", "/api/product-import", { text: valid })).body, {
        addedCount: 0, skippedCount: 1, rows: [{ line: 1, problem: "SKU already in use" }],
    });
});
