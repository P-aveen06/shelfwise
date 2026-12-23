import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const expense = { spentOn: "2027-01-05", category: "rent", amountCents: 90000 };

async function postExpense(request, values = expense) {
    return request("POST", "/api/expenses", values);
}

test("POST /api/expenses creates expenses with optional notes and numeric IDs", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await postExpense(request, { ...expense, note: " January " }), {
        status: 201, body: { id: 1, ...expense, note: "January" },
    });
    assert.deepEqual(await postExpense(request), {
        status: 201, body: { id: 2, ...expense, note: null },
    });
});

test("POST /api/expenses validates categories, amounts, and dates", async (t) => {
    const request = await startApp(t);
    for (const category of ["rent", "wages", "supplies", "marketing", "other"]) {
        assert.equal((await postExpense(request, { ...expense, category })).status, 201);
    }
    assert.deepEqual(await postExpense(request, { ...expense, category: "misc" }), {
        status: 400, body: { error: "category must be one of rent, wages, supplies, marketing, other" },
    });
    assert.equal((await postExpense(request, { ...expense, amountCents: 1 })).status, 201);
    assert.deepEqual(await postExpense(request, { ...expense, amountCents: 0 }), {
        status: 400, body: { error: "amountCents must be at least 1" },
    });
    assert.equal((await postExpense(request, { ...expense, spentOn: "2024-02-29" })).status, 201);
    assert.deepEqual(await postExpense(request, { ...expense, spentOn: "2027-02-29" }), {
        status: 400, body: { error: "spentOn must be a real date like 2027-01-31" },
    });
});

test("GET /api/expenses orders by date and then descending ID", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/expenses"), { status: 200, body: [] });
    await postExpense(request, { ...expense, spentOn: "2027-01-04" });
    const sameDateFirst = await postExpense(request);
    const sameDateLast = await postExpense(request, { ...expense, category: "wages" });
    await postExpense(request, { ...expense, spentOn: "2027-01-06" });
    assert.deepEqual((await request("GET", "/api/expenses")).body.map(({ id }) => id), [4, 3, 2, 1]);
    assert.equal(sameDateLast.body.id, sameDateFirst.body.id + 1);
});

test("DELETE /api/expenses/:id deletes an expense and reports a missing one", async (t) => {
    const request = await startApp(t);
    const created = await postExpense(request);
    assert.deepEqual(await request("DELETE", `/api/expenses/${created.body.id}`), { status: 204, body: undefined });
    assert.deepEqual(await request("DELETE", `/api/expenses/${created.body.id}`), {
        status: 404, body: { error: "Expense not found" },
    });
});
