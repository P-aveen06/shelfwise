import { badRequest, conflict } from "../../shared/errors.js";
import { readChoice, readDate, readText, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS discounts (
        id INTEGER PRIMARY KEY,
        code TEXT NOT NULL COLLATE NOCASE UNIQUE,
        kind TEXT NOT NULL,
        value INTEGER NOT NULL,
        startsOn TEXT,
        endsOn TEXT
    )
`;

export function routes(api, db) {
    api.post("/discounts", (request, response) => {
        const code = readText(request.body, "code").toUpperCase();
        const kind = readChoice(request.body, "kind", ["percent", "amount"]);
        const value = readWholeNumber(request.body, "value", {
            min: 1,
            ...(kind === "percent" ? { max: 100 } : {}),
        });
        const startsOn = readDate(request.body, "startsOn", { optional: true });
        const endsOn = readDate(request.body, "endsOn", { optional: true });
        if (startsOn !== null && endsOn !== null && endsOn < startsOn) {
            throw badRequest("endsOn must not be before startsOn");
        }
        const existing = db.prepare("SELECT id FROM discounts WHERE code = ?").get(code);
        if (existing) {
            throw conflict("Code already exists");
        }
        const result = db.prepare(`
            INSERT INTO discounts (code, kind, value, startsOn, endsOn)
            VALUES (?, ?, ?, ?, ?)
        `).run(code, kind, value, startsOn, endsOn);
        response.status(201).json(db.prepare("SELECT * FROM discounts WHERE id = ?").get(Number(result.lastInsertRowid)));
    });

    api.get("/discounts", (_request, response) => {
        response.json(db.prepare("SELECT * FROM discounts ORDER BY code").all());
    });
}
