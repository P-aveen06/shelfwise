import { conflict, notFound } from "../../shared/errors.js";
import { readChoice, readId, readText, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS stock_movements (
        id INTEGER PRIMARY KEY,
        productId INTEGER NOT NULL REFERENCES products(id),
        type TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        note TEXT,
        balance INTEGER NOT NULL
    )
`;

export function routes(api, db) {
    api.get("/stock", (request, response) => {
        const low = readChoice(request.query, "low", ["true", "false"], { fallback: "false" }) === "true";
        const stock = db.prepare(`
            SELECT products.id AS productId, products.name, products.sku,
                   COALESCE(SUM(CASE stock_movements.type
                       WHEN 'in' THEN stock_movements.quantity
                       WHEN 'out' THEN -stock_movements.quantity
                   END), 0) AS onHand,
                   products.reorderLevel
            FROM products
            LEFT JOIN stock_movements ON stock_movements.productId = products.id
            WHERE products.archived = 0
            GROUP BY products.id
            ORDER BY products.name COLLATE NOCASE, products.name
        `).all().map((product) => ({
            ...product,
            low: product.onHand <= product.reorderLevel,
        }));
        response.json(low ? stock.filter((product) => product.low) : stock);
    });

    api.post("/products/:id/movements", (request, response) => {
        const productId = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM products WHERE id = ?").get(productId)) {
            throw notFound("Product not found");
        }
        const type = readChoice(request.body, "type", ["in", "out"]);
        const quantity = readWholeNumber(request.body, "quantity", { min: 1 });
        const note = readText(request.body, "note", { optional: true });
        const current = db.prepare("SELECT balance FROM stock_movements WHERE productId = ? ORDER BY id DESC LIMIT 1").get(productId)?.balance ?? 0;
        if (type === "out" && quantity > current) {
            throw conflict("Not enough stock");
        }
        const balance = type === "in" ? current + quantity : current - quantity;
        const result = db.prepare(`
            INSERT INTO stock_movements (productId, type, quantity, note, balance)
            VALUES (?, ?, ?, ?, ?)
        `).run(productId, type, quantity, note, balance);
        response.status(201).json(db.prepare("SELECT id, productId, type, quantity, note, balance FROM stock_movements WHERE id = ?").get(Number(result.lastInsertRowid)));
    });

    api.get("/products/:id/movements", (request, response) => {
        const productId = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM products WHERE id = ?").get(productId)) {
            throw notFound("Product not found");
        }
        response.json(db.prepare("SELECT id, productId, type, quantity, note, balance FROM stock_movements WHERE productId = ? ORDER BY id DESC").all(productId));
    });
}
