import { badRequest } from "../../shared/errors.js";
import { readDate } from "../../shared/validation.js";

export function routes(api, db) {
    api.get("/reports/days", (request, response) => {
        const from = readDate(request.query, "from");
        const to = readDate(request.query, "to");
        if (from > to) throw badRequest("from must not be after to");
        const start = new Date(`${from}T00:00:00.000Z`).getTime();
        const end = new Date(`${to}T00:00:00.000Z`).getTime();
        const dayCount = (end - start) / 86400000 + 1;
        if (dayCount > 92) throw badRequest("Choose at most 92 days");

        const rows = db.prepare(`
            SELECT s.soldOn AS date, COUNT(DISTINCT s.id) AS saleCount,
                COALESCE(SUM(sl.quantity * sl.priceCents), 0) - (SELECT COALESCE(SUM(s2.discountCents), 0) FROM sales s2 WHERE s2.soldOn = s.soldOn) AS totalCents
            FROM sales s
            LEFT JOIN sale_lines sl ON sl.saleId = s.id
            WHERE s.soldOn >= ? AND s.soldOn <= ?
            GROUP BY s.soldOn
        `).all(from, to);
        const totals = new Map(rows.map((row) => [row.date, {
            saleCount: Number(row.saleCount),
            totalCents: Number(row.totalCents),
        }]));
        const days = [];
        for (let timestamp = start; timestamp <= end; timestamp += 86400000) {
            const date = new Date(timestamp).toISOString().slice(0, 10);
            const total = totals.get(date) ?? { saleCount: 0, totalCents: 0 };
            days.push({ date, ...total });
        }
        response.json(days);
    });

    api.get("/reports/products", (request, response) => {
        const from = readDate(request.query, "from");
        const to = readDate(request.query, "to");
        if (from > to) throw badRequest("from must not be after to");

        const rows = db.prepare(`
            SELECT sl.productId, sl.name, SUM(sl.quantity) AS quantity,
                SUM(sl.quantity * sl.priceCents) AS totalCents
            FROM sales s
            JOIN sale_lines sl ON sl.saleId = s.id
            WHERE s.soldOn >= ? AND s.soldOn <= ?
            GROUP BY sl.productId, sl.name
            ORDER BY totalCents DESC, sl.name ASC
        `).all(from, to);
        response.json(rows.map((row) => ({
            productId: Number(row.productId),
            name: row.name,
            quantity: Number(row.quantity),
            totalCents: Number(row.totalCents),
        })));
    });
}
