import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const count = { openingCents: 10000, cashSalesCents: 25000, countedCents: 34900 };

async function save(request, date = "2027-01-04", values = count) {
    return request("PUT", `/api/cash-counts/${date}`, values);
}

test("adds up notes and coins without saving a cash count", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("POST", "/api/cash-counts/add-up", {
        pieces: [{ valueCents: 5000, count: 3 }, { valueCents: 200, count: 7 }],
    }), {
        status: 200,
        body: {
            totalCents: 16400,
            pieces: [
                { valueCents: 5000, count: 3, subtotalCents: 15000 },
                { valueCents: 200, count: 7, subtotalCents: 1400 },
            ],
        },
    });
    assert.deepEqual(await request("GET", "/api/cash-counts"), { status: 200, body: [] });
    assert.deepEqual(await request("POST", "/api/cash-counts/add-up", { pieces: [] }), {
        status: 200, body: { totalCents: 0, pieces: [] },
    });
});

test("accepts every denomination and rejects unsupported values", async (t) => {
    const request = await startApp(t);
    const denominations = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
    const supported = await request("POST", "/api/cash-counts/add-up", {
        pieces: denominations.map((valueCents) => ({ valueCents, count: 1 })),
    });
    assert.equal(supported.status, 200);
    assert.equal(supported.body.totalCents, 18888);
    const unsupported = await request("POST", "/api/cash-counts/add-up", {
        pieces: [{ valueCents: 3, count: 1 }],
    });
    assert.deepEqual(unsupported, { status: 400, body: { error: "Unknown note or coin" } });
});

test("validates add-up pieces and nonnegative counts", async (t) => {
    const request = await startApp(t);
    assert.equal((await request("POST", "/api/cash-counts/add-up", {
        pieces: [{ valueCents: 1, count: 0 }],
    })).status, 200);
    assert.deepEqual(await request("POST", "/api/cash-counts/add-up", {
        pieces: [{ valueCents: 1, count: -1 }],
    }), { status: 400, body: { error: "count must be at least 0" } });
    assert.deepEqual(await request("POST", "/api/cash-counts/add-up", { pieces: {} }), {
        status: 400, body: { error: "pieces must be a list" },
    });
    assert.deepEqual(await request("POST", "/api/cash-counts/add-up", {}), {
        status: 400, body: { error: "pieces must be a list" },
    });
});

test("deletes saved counts and reports missing counts", async (t) => {
    const request = await startApp(t);
    await save(request);
    assert.equal((await request("DELETE", "/api/cash-counts/2027-01-04")).status, 204);
    assert.deepEqual(await request("DELETE", "/api/cash-counts/2027-01-05"), {
        status: 404, body: { error: "Count not found" },
    });
    assert.deepEqual(await request("GET", "/api/cash-counts"), { status: 200, body: [] });
});

test("saves and calculates a cash count", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await save(request), {
        status: 200,
        body: { date: "2027-01-04", ...count, expectedCents: 35000, differenceCents: -100 },
    });
});

test("calculates short, exact, and over counts", async (t) => {
    const request = await startApp(t);
    for (const [date, values, expectedCents, differenceCents] of [
        ["2027-01-04", { openingCents: 0, cashSalesCents: 0, countedCents: 0 }, 0, 0],
        ["2027-01-05", { openingCents: 12000, cashSalesCents: 3000, countedCents: 16000 }, 15000, 1000],
        ["2027-01-06", { openingCents: 500, cashSalesCents: 200, countedCents: 600 }, 700, -100],
    ]) {
        const response = await save(request, date, values);
        assert.equal(response.body.expectedCents, expectedCents);
        assert.equal(response.body.differenceCents, differenceCents);
    }
});

test("replaces same-date counts and lists newest first", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/cash-counts"), { status: 200, body: [] });
    await save(request);
    await save(request, "2027-01-06", { openingCents: 12000, cashSalesCents: 20000, countedCents: 32000 });
    const replacement = { openingCents: 11000, cashSalesCents: 25000, countedCents: 36000 };
    await save(request, "2027-01-04", replacement);
    assert.deepEqual((await request("GET", "/api/cash-counts")).body, [
        { date: "2027-01-06", openingCents: 12000, cashSalesCents: 20000, countedCents: 32000, expectedCents: 32000, differenceCents: 0 },
        { date: "2027-01-04", ...replacement, expectedCents: 36000, differenceCents: 0 },
    ]);
});

test("rejects missing or negative amounts and invalid dates without saving", async (t) => {
    const request = await startApp(t);
    for (const field of ["openingCents", "cashSalesCents", "countedCents"]) {
        const missing = { ...count };
        delete missing[field];
        const missingResponse = await save(request, "2027-01-04", missing);
        assert.equal(missingResponse.status, 400);
        assert.match(missingResponse.body.error, new RegExp(`${field} is required`));
        const negativeResponse = await save(request, "2027-01-04", { ...count, [field]: -1 });
        assert.equal(negativeResponse.status, 400);
        assert.match(negativeResponse.body.error, new RegExp(`${field} must be at least 0`));
    }
    const invalidDate = await save(request, "2027-02-29");
    assert.equal(invalidDate.status, 400);
    assert.match(invalidDate.body.error, /date must be a real date/);
    assert.deepEqual(await request("GET", "/api/cash-counts"), { status: 200, body: [] });
});

