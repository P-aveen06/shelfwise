import { notFound } from "../../shared/errors.js";
import { readChoice, readDate, readId, readText, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS expenses (
        id INTEGER PRIMARY KEY,
        spentOn TEXT NOT NULL,
        category TEXT NOT NULL,
        amountCents INTEGER NOT NULL,
        note TEXT
    )
`;

export function routes(api, db) {
    api.post("/expenses", (request, response) => {
        const spentOn = readDate(request.body, "spentOn");
        const category = readChoice(request.body, "category", ["rent", "wages", "supplies", "marketing", "other"]);
        const amountCents = readWholeNumber(request.body, "amountCents", { min: 1 });
        const note = readText(request.body, "note", { optional: true });
        const result = db.prepare("INSERT INTO expenses (spentOn, category, amountCents, note) VALUES (?, ?, ?, ?)")
            .run(spentOn, category, amountCents, note);
        response.status(201).json(db.prepare("SELECT * FROM expenses WHERE id = ?").get(Number(result.lastInsertRowid)));
    });

    api.get("/expenses", (_request, response) => {
        response.json(db.prepare("SELECT * FROM expenses ORDER BY spentOn DESC, id DESC").all());
    });

    api.delete("/expenses/:id", (request, response) => {
        const id = readId(request.params, "id");
        const result = db.prepare("DELETE FROM expenses WHERE id = ?").run(id);
        if (result.changes === 0) throw notFound("Expense not found");
        response.status(204).end();
    });
}
