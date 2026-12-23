import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const discount = { code: "SPRING10", kind: "percent", value: 10 };

async function postDiscount(request, values = discount) {
    return request("POST", "/api/discounts", values);
}

test("POST /api/discounts creates a discount with optional dates", async (t) => {
    const request = await startApp(t);
    const response = await postDiscount(request);
    assert.equal(response.status, 201);
    assert.deepEqual(response.body, { id: 1, ...discount, startsOn: null, endsOn: null });

    const dated = await postDiscount(request, { ...discount, code: "DATED", startsOn: "2027-03-10", endsOn: "2027-03-11" });
    assert.equal(dated.status, 201);
    assert.equal(dated.body.startsOn, "2027-03-10");
    assert.equal(dated.body.endsOn, "2027-03-11");
});

test("POST /api/discounts validates kind, values, dates, and code", async (t) => {
    const request = await startApp(t);
    for (const values of [
        { code: "P1", kind: "percent", value: 1 },
        { code: "P100", kind: "percent", value: 100 },
        { code: "A1", kind: "amount", value: 1 },
    ]) assert.equal((await postDiscount(request, values)).status, 201);

    for (const [values, error] of [
        [{ ...discount, code: "P0", value: 0 }, "value must be at least 1"],
        [{ ...discount, code: "P101", value: 101 }, "value must be at most 100"],
        [{ ...discount, code: "A0", kind: "amount", value: 0 }, "value must be at least 1"],
        [{ ...discount, code: "FRACTION", value: 1.5 }, "value must be a whole number"],
        [{ ...discount, code: "BADKIND", kind: "fixed" }, "kind must be one of percent, amount"],
        [{ ...discount, code: "   " }, "code is required"],
        [{ ...discount, code: "EARLY", startsOn: "2027-03-11", endsOn: "2027-03-10" }, "endsOn must not be before startsOn"],
    ]) {
        assert.deepEqual(await postDiscount(request, values), { status: 400, body: { error } });
    }
    assert.equal((await postDiscount(request, { ...discount, code: "AMOUNT2", kind: "amount", value: 2 })).status, 201);
});

test("checks discounts, case-insensitively, with whole-cent rounding and amount caps", async (t) => {
    const request = await startApp(t);
    await postDiscount(request);
    assert.deepEqual(await request("POST", "/api/discounts/check", { code: "sPrInG10", totalCents: 2550, date: "2027-03-01" }), {
        status: 200, body: { code: "SPRING10", discountCents: 255, payCents: 2295 },
    });
    await postDiscount(request, { ...discount, code: "ROUND10" });
    assert.deepEqual((await request("POST", "/api/discounts/check", { code: "ROUND10", totalCents: 1999, date: "2027-03-01" })).body,
        { code: "ROUND10", discountCents: 199, payCents: 1800 });
    await postDiscount(request, { code: "AMOUNT100", kind: "amount", value: 100 });
    await postDiscount(request, { code: "AMOUNT500", kind: "amount", value: 500 });
    assert.deepEqual((await request("POST", "/api/discounts/check", { code: "AMOUNT100", totalCents: 300, date: "2027-03-01" })).body,
        { code: "AMOUNT100", discountCents: 100, payCents: 200 });
    assert.deepEqual((await request("POST", "/api/discounts/check", { code: "AMOUNT500", totalCents: 300, date: "2027-03-01" })).body,
        { code: "AMOUNT500", discountCents: 300, payCents: 0 });
});

test("checks date boundaries and unknown codes", async (t) => {
    const request = await startApp(t);
    await postDiscount(request, { ...discount, code: "DATED10", startsOn: "2027-03-10", endsOn: "2027-03-11" });
    const check = (date, code = "DATED10") => request("POST", "/api/discounts/check", { code, totalCents: 1000, date });
    assert.deepEqual(await check("2027-03-09"), { status: 409, body: { error: "Code is not valid on this date" } });
    assert.equal((await check("2027-03-10")).status, 200);
    assert.equal((await check("2027-03-11")).status, 200);
    assert.deepEqual(await check("2027-03-12"), { status: 409, body: { error: "Code is not valid on this date" } });
    assert.deepEqual(await check("2027-03-10", "MISSING10"), { status: 404, body: { error: "Code not found" } });
});

test("deletes a discount and reports a missing code", async (t) => {
    const request = await startApp(t);
    const created = await postDiscount(request);
    assert.equal((await request("DELETE", `/api/discounts/${created.body.id}`)).status, 204);
    assert.deepEqual(await request("DELETE", `/api/discounts/${created.body.id}`), { status: 404, body: { error: "Code not found" } });
});

test("codes are uppercase, unique without regard to case, and listed by code", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/discounts"), { status: 200, body: [] });
    const created = await postDiscount(request, { ...discount, code: "spring10" });
    assert.equal(created.body.code, "SPRING10");
    assert.deepEqual(await postDiscount(request, { ...discount, kind: "amount" }), {
        status: 409, body: { error: "Code already exists" },
    });
    assert.equal((await postDiscount(request, { ...discount, code: "ALPHA" })).status, 201);
    assert.equal((await postDiscount(request, { ...discount, code: "ZULU" })).status, 201);
    assert.deepEqual((await request("GET", "/api/discounts")).body.map(({ code }) => code), ["ALPHA", "SPRING10", "ZULU"]);
});
