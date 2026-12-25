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
    assert.deepEqual(await request("POST", "/api/product-import/preview", { text: "" }), { status: 400, body: { error: "text is required" } });
    assert.deepEqual(await request("POST", "/api/product-import/preview", { text: " \n \t " }), { status: 400, body: { error: "text is required" } });
});

test("preview reports first row problems and continues with numeric values", async (t) => {
    const request = await startApp(t);
    const text = [
        "Blue mug,MUG-1,12.50", "Blue mug,MUG-1,12.50,5,5", ",MUG-1,12.50,5", "Blue mug,,12.50,5",
        "Blue mug,MUG-1,Price is not a number,5", "Blue mug,MUG-1,12.50,1.5", valid,
    ].join("\n");
    const response = await request("POST", "/api/product-import/preview", { text });
    assert.deepEqual(response.body.rows, [
        { line: 1, problem: "Needs 4 values" }, { line: 2, problem: "Needs 4 values" },
        { line: 3, problem: "Name is missing" }, { line: 4, problem: "SKU is missing" },
        { line: 5, problem: "Price is not a number" }, { line: 6, problem: "Reorder level is not a whole number" },
        { line: 7, name: "Blue mug", sku: "MUG-1", priceCents: 1250, reorderLevel: 5, problem: null },
    ]);
    const numeric = await request("POST", "/api/product-import/preview", { text: "Good,SKU-2,0,0\nBad,SKU-3,nope,nope" });
    assert.deepEqual(numeric.body.rows.map(({ problem }) => problem), [null, "Price is not a number"]);
    assert.deepEqual(Object.keys(numeric.body.rows[1]), ["line", "problem"]);
});

test("preview rejects existing and earlier duplicate SKUs case-insensitively without saving", async (t) => {
    const request = await startApp(t);
    assert.equal((await request("POST", "/api/products", { name: "Existing", sku: "OLD-1", priceCents: 1, reorderLevel: 0 })).status, 201);
    const response = await request("POST", "/api/product-import/preview", { text: "A,NEW-1,1,2\nB,new-1,2,3\nC,old-1,3,4\nD,OTHER,4,5" });
    assert.deepEqual(response.body.rows.map((row) => row.problem), [null, "SKU already in use", "SKU already in use", null]);
    assert.deepEqual((await request("GET", "/api/products")).body.map(({ sku }) => sku), ["OLD-1"]);
});
