import { notFound } from "../../shared/errors.js";
import { readDate, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS requests (
        id INTEGER PRIMARY KEY,
        item TEXT NOT NULL COLLATE NOCASE UNIQUE,
        count INTEGER NOT NULL,
        firstAskedOn TEXT NOT NULL,
        lastAskedOn TEXT NOT NULL
    )
`;

export function routes(api, db) {
    api.post("/requests", (request, response) => {
        const item = readText(request.body, "item");
        const askedOn = readDate(request.body, "askedOn");
        const existing = db.prepare("SELECT id FROM requests WHERE item = ?").get(item);
        if (existing) {
            const result = db.prepare(`
                UPDATE requests SET count = count + 1, lastAskedOn = ? WHERE id = ?
            `).run(askedOn, existing.id);
            response.status(200).json(db.prepare("SELECT id, item, count, firstAskedOn, lastAskedOn FROM requests WHERE id = ?").get(Number(result.lastInsertRowid) || existing.id));
            return;
        }
        const result = db.prepare(`
            INSERT INTO requests (item, count, firstAskedOn, lastAskedOn) VALUES (?, 1, ?, ?)
        `).run(item, askedOn, askedOn);
        response.status(201).json(db.prepare("SELECT id, item, count, firstAskedOn, lastAskedOn FROM requests WHERE id = ?").get(Number(result.lastInsertRowid)));
    });

    api.get("/requests", (_request, response) => {
        response.json(db.prepare(`
            SELECT id, item, count, firstAskedOn, lastAskedOn FROM requests
            ORDER BY count DESC, item COLLATE NOCASE, item
        `).all());
    });

    api.delete("/requests/:id", (request, response) => {
        const id = readId(request.params, "id");
        const result = db.prepare("DELETE FROM requests WHERE id = ?").run(id);
        if (result.changes === 0) throw notFound("Request not found");
        response.status(204).end();
    });
}
