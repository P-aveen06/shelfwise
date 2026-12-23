import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

const giftCard = { buyer: "Asha Rao", amountCents: 5000, soldOn: "2027-01-04" };

async function postGiftCard(request, values = giftCard) {
    return request("POST", "/api/gift-cards", values);
}

test("POST creates gift cards with generated numbers and remaining balances", async (t) => {
    const request = await startApp(t);
    const response = await postGiftCard(request);
    assert.equal(response.status, 201);
    assert.deepEqual(response.body, {
        id: 1, ...giftCard, leftCents: 5000, number: "GC-0001",
    });
});

test("lists gift cards in descending ID order and retrieves a card by ID", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/gift-cards"), { status: 200, body: [] });
    await postGiftCard(request, { buyer: "Ravi Sen", amountCents: 500, soldOn: "2027-01-04" });
    await postGiftCard(request, { buyer: "Nila Das", amountCents: 700, soldOn: "2027-01-05" });
    const list = await request("GET", "/api/gift-cards");
    assert.deepEqual(list.body.map(({ id, buyer }) => ({ id, buyer })), [
        { id: 2, buyer: "Nila Das" }, { id: 1, buyer: "Ravi Sen" },
    ]);
    assert.deepEqual(await request("GET", "/api/gift-cards/1"), {
        status: 200,
        body: { id: 1, buyer: "Ravi Sen", amountCents: 500, soldOn: "2027-01-04", leftCents: 500, number: "GC-0001" },
    });
    assert.deepEqual(await request("GET", "/api/gift-cards/999999"), {
        status: 404, body: { error: "Gift card not found" },
    });
});

test("validates buyer, amount bounds, and sold date", async (t) => {
    const request = await startApp(t);
    for (const [values, error] of [
        [{ ...giftCard, buyer: "   " }, "buyer is required"],
        [{ ...giftCard, amountCents: 499 }, "amountCents must be at least 500"],
        [{ ...giftCard, amountCents: 50001 }, "amountCents must be at most 50000"],
        [{ ...giftCard, soldOn: "2027-02-30" }, "soldOn must be a real date like 2027-01-31"],
    ]) {
        assert.deepEqual(await postGiftCard(request, values), { status: 400, body: { error } });
    }
    for (const amountCents of [500, 50000]) {
        const response = await postGiftCard(request, { ...giftCard, amountCents });
        assert.equal(response.status, 201);
        assert.equal(response.body.amountCents, amountCents);
        assert.equal(response.body.leftCents, amountCents);
    }
});
