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

test("deletes a checklist step and reports a missing step", async (t) => {
    const request = await startApp(t);
    const created = await request("POST", "/api/checklist-steps", { moment: "opening", text: "Turn on the lights" });
    assert.equal((await request("DELETE", `/api/checklist-steps/${created.body.id}`)).status, 204);
    assert.deepEqual(await request("DELETE", `/api/checklist-steps/${created.body.id}`), {
        status: 404, body: { error: "Step not found" },
    });
});
