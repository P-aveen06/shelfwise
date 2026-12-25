import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

async function create(request, sender, expectedOn = "2027-01-12", boxes = 1) {
    return request("POST", "/api/deliveries", { sender, expectedOn, boxes });
}

test("creates deliveries with trimmed sender and numeric ID", async (t) => {
    const request = await startApp(t);
    const result = await create(request, "  Kiln Works  ", "2027-01-12", 3);
    assert.equal(result.status, 201);
    assert.deepEqual(result.body, { id: 1, sender: "Kiln Works", expectedOn: "2027-01-12", boxes: 3, arrivedOn: null });
});

test("lists deliveries by expected date and ID", async (t) => {
    const request = await startApp(t);
    assert.deepEqual((await request("GET", "/api/deliveries")).body, []);
    const later = await create(request, "Harbor Parcel", "2027-01-13", 2);
    const earliest = await create(request, "Maple Freight", "2027-01-12", 1);
    const tied = await create(request, "Cedar Courier", "2027-01-12", 4);
    assert.deepEqual((await request("GET", "/api/deliveries")).body, [earliest.body, tied.body, later.body]);
});

test("lists open deliveries in expected-date order with days late", async (t) => {
    const request = await startApp(t);
    await create(request, "Future", "2027-01-16", 6);
    await create(request, "Late", "2027-01-12", 2);
    await create(request, "Due", "2027-01-15", 3);
    const arrived = await create(request, "Arrived", "2027-01-10", 1);
    await request("POST", `/api/deliveries/${arrived.body.id}/arrive`, { arrivedOn: "2027-01-15" });

    const result = await request("GET", "/api/deliveries/open?on=2027-01-15");
    assert.deepEqual(result.body, [
        { id: 2, sender: "Late", expectedOn: "2027-01-12", boxes: 2, daysLate: 3 },
        { id: 3, sender: "Due", expectedOn: "2027-01-15", boxes: 3, daysLate: 0 },
        { id: 1, sender: "Future", expectedOn: "2027-01-16", boxes: 6, daysLate: 0 },
    ]);
});

test("open deliveries are empty when all deliveries have arrived", async (t) => {
    const request = await startApp(t);
    const delivery = await create(request, "Closed");
    await request("POST", `/api/deliveries/${delivery.body.id}/arrive`, { arrivedOn: "2027-01-15" });
    assert.deepEqual((await request("GET", "/api/deliveries/open?on=2027-01-15")).body, []);
});

test("open deliveries require a valid on date", async (t) => {
    const request = await startApp(t);
    for (const path of ["/api/deliveries/open", "/api/deliveries/open?on=not-a-date", "/api/deliveries/open?on=2027-02-29"]) {
        const result = await request("GET", path);
        assert.equal(result.status, 400);
        assert.equal(typeof result.body.error, "string");
    }
});

test("arrivals calculate late days and reject repeated arrival", async (t) => {
    const request = await startApp(t);
    const late = await create(request, "Juniper Supply");
    const lateArrival = await request("POST", `/api/deliveries/${late.body.id}/arrive`, { arrivedOn: "2027-01-13" });
    assert.deepEqual(lateArrival, { status: 200, body: { arrivedOn: "2027-01-13", daysLate: 1 } });
    assert.deepEqual(await request("POST", `/api/deliveries/${late.body.id}/arrive`, { arrivedOn: "2027-01-13" }), { status: 409, body: { error: "Delivery already arrived" } });

    const onTime = await create(request, "River Cartage", "2027-01-14");
    const early = await create(request, "Pine Route", "2027-01-15");
    assert.deepEqual((await request("POST", `/api/deliveries/${onTime.body.id}/arrive`, { arrivedOn: "2027-01-14" })).body, { arrivedOn: "2027-01-14", daysLate: 0 });
    assert.deepEqual((await request("POST", `/api/deliveries/${early.body.id}/arrive`, { arrivedOn: "2027-01-14" })).body, { arrivedOn: "2027-01-14", daysLate: 0 });
});

test("validates sender, boxes and dates", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await create(request, "", "2027-01-12", 3), { status: 400, body: { error: "sender is required" } });
    assert.equal((await create(request, "Willow Goods", "2027-01-12", 1)).status, 201);
    assert.deepEqual(await create(request, "Willow Goods", "2027-01-12", 0), { status: 400, body: { error: "boxes must be at least 1" } });
    assert.equal((await create(request, "Willow Goods", "2027-01-12", 1)).status, 201);
    const unreal = await create(request, "Willow Goods", "2027-02-29", 1);
    assert.equal(unreal.status, 400);
    assert.equal(typeof unreal.body.error, "string");
    assert.equal((await create(request, "Willow Goods", "2028-02-29", 1)).status, 201);
});

test("rejects missing deliveries and invalid arrival dates", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("POST", "/api/deliveries/999/arrive", { arrivedOn: "2027-01-13" }), { status: 404, body: { error: "Delivery not found" } });
    const delivery = await create(request, "Oak Freight");
    assert.equal((await request("POST", `/api/deliveries/${delivery.body.id}/arrive`, { arrivedOn: "2027-02-29" })).status, 400);
    assert.deepEqual(await request("POST", "/api/deliveries/not-an-id/arrive", { arrivedOn: "2027-01-13" }), { status: 404, body: { error: "Not found" } });
});
