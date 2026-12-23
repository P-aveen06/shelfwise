import { badRequest } from "../../shared/errors.js";
import { readDate } from "../../shared/validation.js";

export function routes(api, db) {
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
