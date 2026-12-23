import { conflict, notFound, badRequest } from "../../shared/errors.js";
import { readDate, readId, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS sales (
        id INTEGER PRIMARY KEY,
        soldOn TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sale_lines (
        id INTEGER PRIMARY KEY,
        saleId INTEGER NOT NULL REFERENCES sales(id),
        productId INTEGER NOT NULL REFERENCES products(id),
        name TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        priceCents INTEGER NOT NULL
    )
`;

export function routes(api, db) {
    api.get("/sales", (_request, response) => {
        const rows = db.prepare(`
            SELECT s.id, s.soldOn, COALESCE(SUM(sl.quantity), 0) AS itemCount,
                COALESCE(SUM(sl.quantity * sl.priceCents), 0) AS totalCents
            FROM sales s LEFT JOIN sale_lines sl ON sl.saleId = s.id
            GROUP BY s.id ORDER BY s.soldOn DESC, s.id DESC
        `).all();
        response.json(rows.map((row) => ({ ...row, id: Number(row.id), itemCount: Number(row.itemCount), totalCents: Number(row.totalCents) })));
    });

    api.get("/sales/summary", (request, response) => {
        const from = readDate(request.query, "from");
        const to = readDate(request.query, "to");
        if (from > to) throw badRequest("from must not be after to");
        const summary = db.prepare(`
            SELECT COUNT(DISTINCT s.id) AS saleCount,
                COALESCE(SUM(sl.quantity), 0) AS itemCount,
                COALESCE(SUM(sl.quantity * sl.priceCents), 0) AS totalCents
            FROM sales s LEFT JOIN sale_lines sl ON sl.saleId = s.id
            WHERE s.soldOn >= ? AND s.soldOn <= ?
        `).get(from, to);
        response.json({ saleCount: Number(summary.saleCount), itemCount: Number(summary.itemCount), totalCents: Number(summary.totalCents) });
    });

    api.get("/sales/:id", (request, response) => {
        const id = readId(request.params, "id");
        const sale = db.prepare("SELECT id, soldOn FROM sales WHERE id = ?").get(id);
        if (!sale) throw notFound("Sale not found");
        const lines = db.prepare("SELECT productId, name, quantity, priceCents FROM sale_lines WHERE saleId = ? ORDER BY id").all(id);
        response.json({ ...sale, id: Number(sale.id), totalCents: lines.reduce((total, line) => total + line.quantity * line.priceCents, 0), lines });
    });

    api.post("/sales", (request, response) => {
        const rawLines = request.body?.lines;
        if (!Array.isArray(rawLines) || rawLines.length === 0) {
            throw badRequest("Add at least one line");
        }
        const soldOn = readDate(request.body, "soldOn");
        const lines = rawLines.map((line) => ({
            productId: readId({ id: String(line?.productId) }, "id"),
            quantity: readWholeNumber(line, "quantity", { min: 1 }),
        }));
        const prepared = lines.map((line) => {
            const product = db.prepare("SELECT id, name, priceCents FROM products WHERE id = ?").get(line.productId);
            if (!product) throw notFound("Product not found");
            const balance = db.prepare("SELECT balance FROM stock_movements WHERE productId = ? ORDER BY id DESC LIMIT 1").get(line.productId)?.balance ?? 0;
            if (line.quantity > balance) throw conflict("Not enough stock");
            return { ...line, name: product.name, priceCents: product.priceCents, balance };
        });

        db.exec("BEGIN IMMEDIATE");
        try {
            const saleResult = db.prepare("INSERT INTO sales (soldOn) VALUES (?)").run(soldOn);
            const id = Number(saleResult.lastInsertRowid);
            for (const line of prepared) {
                db.prepare("INSERT INTO sale_lines (saleId, productId, name, quantity, priceCents) VALUES (?, ?, ?, ?, ?)")
                    .run(id, line.productId, line.name, line.quantity, line.priceCents);
                const balance = line.balance - line.quantity;
                db.prepare("INSERT INTO stock_movements (productId, type, quantity, note, balance) VALUES (?, 'out', ?, ?, ?)")
                    .run(line.productId, line.quantity, `Sale ${id}`, balance);
            }
            db.exec("COMMIT");
            const responseLines = prepared.map(({ productId, name, quantity, priceCents }) => ({ productId, name, quantity, priceCents }));
            response.status(201).json({ id, soldOn, totalCents: responseLines.reduce((total, line) => total + line.quantity * line.priceCents, 0), lines: responseLines });
        } catch (error) {
            db.exec("ROLLBACK");
            throw error;
        }
    });
}
