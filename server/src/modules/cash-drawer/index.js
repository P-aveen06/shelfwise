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
