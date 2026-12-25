import { badRequest, conflict, notFound } from "../../shared/errors.js";
import { readChoice, readDate, readId, readText, readWholeNumber } from "../../shared/validation.js";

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

export function workOutDiscount(db, code, totalCents, date) {
    const discount = db.prepare("SELECT * FROM discounts WHERE code = ?").get(code);
    if (!discount) throw notFound("Code not found");
    if ((discount.startsOn !== null && date < discount.startsOn) || (discount.endsOn !== null && date > discount.endsOn)) {
        throw conflict("Code is not valid on this date");
    }
    const discountCents = discount.kind === "percent"
        ? Math.floor(totalCents * discount.value / 100)
        : Math.min(totalCents, discount.value);
    return { code: discount.code, discountCents, payCents: totalCents - discountCents };
}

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

    api.post("/discounts/check", (request, response) => {
        const code = readText(request.body, "code");
        const totalCents = readWholeNumber(request.body, "totalCents", { min: 0 });
        const date = readDate(request.body, "date");
        response.json(workOutDiscount(db, code, totalCents, date));
    });

    api.delete("/discounts/:id", (request, response) => {
        const id = readId(request.params, "id");
        const result = db.prepare("DELETE FROM discounts WHERE id = ?").run(id);
        if (result.changes === 0) throw notFound("Code not found");
        response.status(204).end();
    });

    api.get("/discounts", (_request, response) => {
        response.json(db.prepare("SELECT * FROM discounts ORDER BY code").all());
    });
}
