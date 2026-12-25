import { badRequest, notFound } from "../../shared/errors.js";
import { readDate, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS cash_counts (
        date TEXT PRIMARY KEY,
        openingCents INTEGER NOT NULL,
        cashSalesCents INTEGER NOT NULL,
        countedCents INTEGER NOT NULL
    )
`;

function withCalculation(count) {
    const expectedCents = count.openingCents + count.cashSalesCents;
    return { ...count, expectedCents, differenceCents: count.countedCents - expectedCents };
}

export function routes(api, db) {
    const denominations = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];

    api.post("/cash-counts/add-up", (request, response) => {
        const pieces = request.body?.pieces;
        if (!Array.isArray(pieces)) throw badRequest("pieces must be a list");
        const calculated = pieces.map((piece) => {
            const valueCents = readWholeNumber(piece, "valueCents", { min: 0 });
            if (!denominations.includes(valueCents)) throw badRequest("Unknown note or coin");
            const count = readWholeNumber(piece, "count", { min: 0 });
            return { valueCents, count, subtotalCents: valueCents * count };
        });
        response.json({
            totalCents: calculated.reduce((total, piece) => total + piece.subtotalCents, 0),
            pieces: calculated,
        });
    });

    api.delete("/cash-counts/:date", (request, response) => {
        const date = readDate(request.params, "date");
        const result = db.prepare("DELETE FROM cash_counts WHERE date = ?").run(date);
        if (result.changes === 0) throw notFound("Count not found");
        response.status(204).end();
    });

    api.put("/cash-counts/:date", (request, response) => {
        const date = readDate(request.params, "date");
        const openingCents = readWholeNumber(request.body, "openingCents", { min: 0 });
        const cashSalesCents = readWholeNumber(request.body, "cashSalesCents", { min: 0 });
        const countedCents = readWholeNumber(request.body, "countedCents", { min: 0 });
        db.prepare(`
            INSERT INTO cash_counts (date, openingCents, cashSalesCents, countedCents)
            VALUES (?, ?, ?, ?)
            ON CONFLICT(date) DO UPDATE SET
                openingCents = excluded.openingCents,
                cashSalesCents = excluded.cashSalesCents,
                countedCents = excluded.countedCents
        `).run(date, openingCents, cashSalesCents, countedCents);
        response.json(withCalculation({ date, openingCents, cashSalesCents, countedCents }));
    });

    api.get("/cash-counts", (_request, response) => {
        const counts = db.prepare(`
            SELECT date, openingCents, cashSalesCents, countedCents
            FROM cash_counts ORDER BY date DESC
        `).all();
        response.json(counts.map(withCalculation));
    });
}
