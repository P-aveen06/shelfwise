import { badRequest, conflict, notFound } from "../../shared/errors.js";
import { readChanges, readChoice, readId, readText, readWholeNumber } from "../../shared/validation.js";
import { updateRow } from "../../shared/sql.js";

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

function assertUniqueSku(db, sku, id) {
    const existing = db.prepare("SELECT id FROM products WHERE lower(sku) = lower(?) AND id != COALESCE(?, -1)").get(sku, id ?? null);
    if (existing) {
        throw conflict("SKU already in use");
    }
}

const productReaders = {
    name: readText,
    sku: readText,
    priceCents: (body, field) => readWholeNumber(body, field, { min: 0 }),
    reorderLevel: (body, field) => readWholeNumber(body, field, { min: 0 }),
    archived: (body, field) => {
        try {
            return Number(readChoice(body, field, [true, false]));
        } catch (error) {
            if (error.status === 400 && error.message.startsWith("archived must be one of")) {
                throw badRequest("archived must be true or false");
            }
            throw error;
        }
    },
};

export function routes(api, db) {
    api.post("/products", (request, response) => {
        const name = readText(request.body, "name");
        const sku = readText(request.body, "sku");
        const priceCents = readWholeNumber(request.body, "priceCents", { min: 0 });
        const reorderLevel = readWholeNumber(request.body, "reorderLevel", { min: 0 });
        assertUniqueSku(db, sku);
        const result = db.prepare(`
            INSERT INTO products (name, sku, priceCents, reorderLevel)
            VALUES (?, ?, ?, ?)
        `).run(name, sku, priceCents, reorderLevel);
        const product = db.prepare("SELECT * FROM products WHERE id = ?").get(Number(result.lastInsertRowid));
        response.status(201).json(productFromRow(product));
    });

    api.get("/products", (request, response) => {
        const archived = request.query.archived === "true";
        const products = db.prepare("SELECT * FROM products WHERE archived = ? ORDER BY name COLLATE NOCASE, name").all(archived ? 1 : 0);
        response.json(products.map(productFromRow));
    });

    api.patch("/products/:id", (request, response) => {
        const id = readId(request.params, "id");
        const changes = readChanges(request.body, productReaders);
        if (Object.hasOwn(changes, "sku")) {
            assertUniqueSku(db, changes.sku, id);
        }
        const product = updateRow(db, "products", id, changes);
        if (!product) {
            throw notFound("Product not found");
        }
        response.json(productFromRow(product));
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
