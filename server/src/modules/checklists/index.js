import { notFound } from "../../shared/errors.js";
import { readChoice, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS checklist_steps (
        id INTEGER PRIMARY KEY,
        moment TEXT NOT NULL,
        text TEXT NOT NULL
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

    api.delete("/checklist-steps/:id", (request, response) => {
        const id = readId(request.params, "id");
        const result = db.prepare("DELETE FROM checklist_steps WHERE id = ?").run(id);
        if (result.changes === 0) throw notFound("Step not found");
        response.status(204).end();
    });
}
