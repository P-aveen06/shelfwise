import { badRequest, notFound } from "../../shared/errors.js";
import { readDate, readId, readText, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS held_sales (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        heldOn TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS held_sale_lines (
        id INTEGER PRIMARY KEY,
        heldSaleId INTEGER NOT NULL REFERENCES held_sales(id) ON DELETE CASCADE,
        productId INTEGER NOT NULL REFERENCES products(id),
        quantity INTEGER NOT NULL
    )
`;

function heldSale(db, id) {
    const sale = db.prepare("SELECT id, name, heldOn FROM held_sales WHERE id = ?").get(id);
    if (!sale) return undefined;
    const lines = db.prepare(`
        SELECT hsl.productId, p.name, p.priceCents, hsl.quantity
        FROM held_sale_lines hsl JOIN products p ON p.id = hsl.productId
        WHERE hsl.heldSaleId = ? ORDER BY hsl.id
    `).all(id).map((line) => ({ ...line, productId: Number(line.productId), priceCents: Number(line.priceCents), quantity: Number(line.quantity) }));
    return {
        id: Number(sale.id), name: sale.name, heldOn: sale.heldOn,
        itemCount: lines.reduce((total, line) => total + line.quantity, 0),
        totalCents: lines.reduce((total, line) => total + line.quantity * line.priceCents, 0),
        lines,
    };
}

export function routes(api, db) {
    api.get("/held-sales", (_request, response) => {
        const ids = db.prepare("SELECT id FROM held_sales ORDER BY heldOn, id").all();
        response.json(ids.map(({ id }) => heldSale(db, Number(id))));
    });

    api.post("/held-sales", (request, response) => {
        const rawLines = request.body?.lines;
        if (!Array.isArray(rawLines) || rawLines.length === 0) throw badRequest("Add at least one line");
        const name = readText(request.body, "name");
        const heldOn = readDate(request.body, "heldOn");
        const lines = rawLines.map((line) => ({
            productId: readId({ id: String(line?.productId) }, "id"),
            quantity: readWholeNumber(line, "quantity", { min: 1 }),
        }));
        for (const line of lines) {
            if (!db.prepare("SELECT id FROM products WHERE id = ?").get(line.productId)) throw notFound("Product not found");
        }
        db.exec("BEGIN IMMEDIATE");
        try {
            const result = db.prepare("INSERT INTO held_sales (name, heldOn) VALUES (?, ?)").run(name, heldOn);
            const id = Number(result.lastInsertRowid);
            for (const line of lines) {
                db.prepare("INSERT INTO held_sale_lines (heldSaleId, productId, quantity) VALUES (?, ?, ?)").run(id, line.productId, line.quantity);
            }
            db.exec("COMMIT");
            response.status(201).json(heldSale(db, id));
        } catch (error) {
            db.exec("ROLLBACK");
            throw error;
        }
    });

    api.delete("/held-sales/:id", (request, response) => {
        const id = readId(request.params, "id");
        const result = db.prepare("DELETE FROM held_sales WHERE id = ?").run(id);
        if (result.changes === 0) throw notFound("Held sale not found");
        response.status(204).end();
    });
}
