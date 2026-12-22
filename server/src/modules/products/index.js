import { notFound } from "../../shared/errors.js";
import { readId, readText, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        sku TEXT NOT NULL,
        priceCents INTEGER NOT NULL,
        reorderLevel INTEGER NOT NULL,
        archived INTEGER NOT NULL DEFAULT 0
    )
`;

export function routes(api, db) {
    api.post("/products", (request, response) => {
        const product = {
            name: readText(request.body, "name"),
            sku: readText(request.body, "sku"),
            priceCents: readWholeNumber(request.body, "priceCents", { min: 0 }),
            reorderLevel: readWholeNumber(request.body, "reorderLevel", { min: 0 }),
        };
        const result = db.prepare(`
            INSERT INTO products (name, sku, priceCents, reorderLevel)
            VALUES (?, ?, ?, ?)
        `).run(product.name, product.sku, product.priceCents, product.reorderLevel);
        response.status(201).json({ id: Number(result.lastInsertRowid), ...product, archived: false });
    });

    api.get("/products", (_request, response) => {
        const products = db.prepare(`
            SELECT id, name, sku, priceCents, reorderLevel, archived
            FROM products ORDER BY name COLLATE NOCASE
        `).all().map((product) => ({ ...product, id: Number(product.id), archived: Boolean(product.archived) }));
        response.json(products);
    });

    api.get("/products/:id", (request, response) => {
        const id = readId(request.params, "id");
        const product = db.prepare(`
            SELECT id, name, sku, priceCents, reorderLevel, archived
            FROM products WHERE id = ?
        `).get(id);
        if (!product) {
            throw notFound("Product not found");
        }
        response.json({ ...product, id: Number(product.id), archived: Boolean(product.archived) });
    });
}
