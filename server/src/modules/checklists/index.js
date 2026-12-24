import { badRequest, notFound } from "../../shared/errors.js";
import { readChoice, readDate, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS checklist_steps (
        id INTEGER PRIMARY KEY,
        moment TEXT NOT NULL,
        text TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS checklist_ticks (
        date TEXT NOT NULL,
        stepId INTEGER NOT NULL REFERENCES checklist_steps(id) ON DELETE CASCADE,
        PRIMARY KEY (date, stepId)
    )
`;

export function routes(api, db) {
    api.post("/checklist-steps", (request, response) => {
        const moment = readChoice(request.body, "moment", ["opening", "closing"]);
        const text = readText(request.body, "text");
        const result = db.prepare("INSERT INTO checklist_steps (moment, text) VALUES (?, ?)").run(moment, text);
        response.status(201).json({ id: Number(result.lastInsertRowid), moment, text });
    });

    api.get("/checklist-steps", (_request, response) => {
        response.json(db.prepare(`
            SELECT id, moment, text FROM checklist_steps
            ORDER BY CASE moment WHEN 'opening' THEN 0 ELSE 1 END, id
        `).all());
    });

    api.get("/checklist-days/:date", (request, response) => {
        const date = readDate(request.params, "date");
        const steps = db.prepare(`
            SELECT s.id, s.moment, s.text, CASE WHEN t.stepId IS NULL THEN 0 ELSE 1 END AS done
            FROM checklist_steps s
            LEFT JOIN checklist_ticks t ON t.stepId = s.id AND t.date = ?
            ORDER BY CASE s.moment WHEN 'opening' THEN 0 ELSE 1 END, s.id
        `).all(date).map((step) => ({ ...step, id: Number(step.id), done: Boolean(step.done) }));
        response.json({ date, doneCount: steps.filter((step) => step.done).length, totalCount: steps.length, steps });
    });

    api.put("/checklist-days/:date/steps/:stepId", (request, response) => {
        const date = readDate(request.params, "date");
        const stepId = readId(request.params, "stepId");
        const { done } = request.body ?? {};
        if (typeof done !== "boolean") throw badRequest("done must be true or false");
        if (!db.prepare("SELECT id FROM checklist_steps WHERE id = ?").get(stepId)) throw notFound("Step not found");
        if (done) {
            db.prepare("INSERT OR IGNORE INTO checklist_ticks (date, stepId) VALUES (?, ?)").run(date, stepId);
        } else {
            db.prepare("DELETE FROM checklist_ticks WHERE date = ? AND stepId = ?").run(date, stepId);
        }
        response.json({ date, stepId, done });
    });

    api.delete("/checklist-steps/:id", (request, response) => {
        const id = readId(request.params, "id");
        const result = db.prepare("DELETE FROM checklist_steps WHERE id = ?").run(id);
        if (result.changes === 0) throw notFound("Step not found");
        response.status(204).end();
    });
}
