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
