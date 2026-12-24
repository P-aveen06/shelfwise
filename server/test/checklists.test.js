import assert from "node:assert/strict";
import test from "node:test";
import { startApp } from "./support.js";

test("creates opening and closing checklist steps", async (t) => {
    const request = await startApp(t);
    for (const [moment, text] of [["opening", "Turn on the lights"], ["closing", "Lock the door"]]) {
        const response = await request("POST", "/api/checklist-steps", { moment, text });
        assert.equal(response.status, 201);
        assert.equal(typeof response.body.id, "number");
        assert.deepEqual(response.body, { id: response.body.id, moment, text });
    }
});

test("validates checklist step moment and text", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("POST", "/api/checklist-steps", { moment: "other", text: "Turn on the lights" }), {
        status: 400, body: { error: "moment must be one of opening, closing" },
    });
    assert.deepEqual(await request("POST", "/api/checklist-steps", { moment: "opening", text: "" }), {
        status: 400, body: { error: "text is required" },
    });
    const valid = await request("POST", "/api/checklist-steps", { moment: "opening", text: "  Turn on the lights  " });
    assert.equal(valid.status, 201);
    assert.equal(valid.body.text, "Turn on the lights");
});

test("lists opening steps before closing steps, preserving insertion order", async (t) => {
    const request = await startApp(t);
    assert.deepEqual(await request("GET", "/api/checklist-steps"), { status: 200, body: [] });
    for (const [moment, text] of [
        ["closing", "Closing first"], ["opening", "Opening first"],
        ["closing", "Closing second"], ["opening", "Opening second"],
    ]) await request("POST", "/api/checklist-steps", { moment, text });
    assert.deepEqual((await request("GET", "/api/checklist-steps")).body.map(({ moment, text }) => ({ moment, text })), [
        { moment: "opening", text: "Opening first" }, { moment: "opening", text: "Opening second" },
        { moment: "closing", text: "Closing first" }, { moment: "closing", text: "Closing second" },
    ]);
});

test("ticks and unticks steps idempotently and isolates dates", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/checklist-steps", { moment: "opening", text: "Count till" });
    const stepId = created.body.id;
    const path = `/api/checklist-days/2027-01-04/steps/${stepId}`;
    for (const done of [true, true]) {
        assert.deepEqual(await request("PUT", path, { done }), {
            status: 200, body: { date: "2027-01-04", stepId, done },
        });
    }
    assert.deepEqual((await request("GET", "/api/checklist-days/2027-01-04")).body, {
        date: "2027-01-04", doneCount: 1, totalCount: 1,
        steps: [{ id: stepId, moment: "opening", text: "Count till", done: true }],
    });
    assert.deepEqual((await request("GET", "/api/checklist-days/2027-01-05")).body.steps[0].done, false);
    for (const done of [false, false]) {
        assert.deepEqual(await request("PUT", path, { done }), {
            status: 200, body: { date: "2027-01-04", stepId, done },
        });
    }
    assert.equal((await request("GET", "/api/checklist-days/2027-01-04")).body.doneCount, 0);
});

test("returns daily steps in checklist order including empty summaries", async (t) => {
    const request = await startApp(t);
    assert.deepEqual((await request("GET", "/api/checklist-days/2027-01-04")).body, {
        date: "2027-01-04", doneCount: 0, totalCount: 0, steps: [],
    });
    const closing = await request("POST", "/api/checklist-steps", { moment: "closing", text: "Lock entry" });
    const opening = await request("POST", "/api/checklist-steps", { moment: "opening", text: "Check taps" });
    assert.deepEqual((await request("GET", "/api/checklist-days/2027-01-04")).body.steps.map(({ id, moment }) => ({ id, moment })), [
        { id: opening.body.id, moment: "opening" }, { id: closing.body.id, moment: "closing" },
    ]);
});

test("validates daily dates, done values, and missing steps", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/checklist-steps", { moment: "opening", text: "Count till" });
    assert.deepEqual(await request("PUT", `/api/checklist-days/2027-01-04/steps/${created.body.id}`, { done: "yes" }), {
        status: 400, body: { error: "done must be true or false" },
    });
    assert.equal((await request("GET", "/api/checklist-days/2027-02-29")).status, 400);
    await request("DELETE", `/api/checklist-steps/${created.body.id}`);
    assert.deepEqual(await request("PUT", `/api/checklist-days/2027-01-04/steps/${created.body.id}`, { done: true }), {
        status: 404, body: { error: "Step not found" },
    });
});

test("deletes a checklist step and reports a missing step", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/checklist-steps", { moment: "opening", text: "Turn on the lights" });
    assert.equal((await request("DELETE", `/api/checklist-steps/${created.body.id}`)).status, 204);
    assert.deepEqual(await request("DELETE", `/api/checklist-steps/${created.body.id}`), {
        status: 404, body: { error: "Step not found" },
    });
});
