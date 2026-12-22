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

function productFromRow(row) {
    return {
        ...row,
        archived: Boolean(row.archived),
    };
}

export function routes(api, db) {
    api.post("/products", (request, response) => {
        const name = readText(request.body, "name");
        const sku = readText(request.body, "sku");
        const priceCents = readWholeNumber(request.body, "priceCents", { min: 0 });
        const reorderLevel = readWholeNumber(request.body, "reorderLevel", { min: 0 });
        const result = db.prepare(`
            INSERT INTO products (name, sku, priceCents, reorderLevel)
            VALUES (?, ?, ?, ?)
        `).run(name, sku, priceCents, reorderLevel);
        const product = db.prepare("SELECT * FROM products WHERE id = ?").get(Number(result.lastInsertRowid));
        response.status(201).json(productFromRow(product));
    });

    api.get("/products", (_request, response) => {
        const products = db.prepare("SELECT * FROM products ORDER BY name COLLATE NOCASE, name").all();
        response.json(products.map(productFromRow));
    });

    api.get("/products/:id", (request, response) => {
        const id = readId(request.params, "id");
        const product = db.prepare("SELECT * FROM products WHERE id = ?").get(id);
        if (!product) {
            throw notFound("Product not found");
        }
        response.json(productFromRow(product));
    });
}
