import { badRequest, conflict, notFound } from "../../shared/errors.js";
import { readChanges, readChoice, readId, readText, readWholeNumber } from "../../shared/validation.js";
import { addMissingColumn, updateRow } from "../../shared/sql.js";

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

const pictureChoices = ["box", "bag", "bottle", "cup", "apple", "soap", "notebook", "pen", "gift", "shirt", "plant", "candle"];
const colorChoices = ["sand", "green", "orange", "blue", "violet", "teal", "pink", "gray"];

const productReaders = {
    name: readText,
    picture: (body, field) => readChoice(body, field, pictureChoices),
    color: (body, field) => readChoice(body, field, colorChoices),
    sku: readText,
    priceCents: (body, field) => readWholeNumber(body, field, { min: 0 }),
    reorderLevel: (body, field) => readWholeNumber(body, field, { min: 0 }),
    categoryId: (body, field) => readWholeNumber(body, field, { min: 1, optional: true }),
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

function getProduct(db, id) {
    return db.prepare(`
        SELECT products.*, categories.name AS categoryName
        FROM products LEFT JOIN categories ON categories.id = products.categoryId
        WHERE products.id = ?
    `).get(id);
}

function assertCategoryExists(db, categoryId) {
    if (categoryId !== null && !db.prepare("SELECT id FROM categories WHERE id = ?").get(categoryId)) {
        throw notFound("Category not found");
    }
}

export function routes(api, db) {
    addMissingColumn(db, "products", "categoryId", "INTEGER REFERENCES categories(id) ON DELETE SET NULL");
    addMissingColumn(db, "products", "picture", "TEXT NOT NULL DEFAULT 'box'");
    addMissingColumn(db, "products", "color", "TEXT NOT NULL DEFAULT 'sand'");
    api.post("/products", (request, response) => {
        const name = readText(request.body, "name");
        const sku = readText(request.body, "sku");
        const priceCents = readWholeNumber(request.body, "priceCents", { min: 0 });
        const reorderLevel = readWholeNumber(request.body, "reorderLevel", { min: 0 });
        const categoryId = readWholeNumber(request.body, "categoryId", { min: 1, optional: true });
        const picture = readChoice(request.body, "picture", pictureChoices, { fallback: "box" });
        const color = readChoice(request.body, "color", colorChoices, { fallback: "sand" });
        assertCategoryExists(db, categoryId);
        assertUniqueSku(db, sku);
        const result = db.prepare(`
            INSERT INTO products (name, sku, priceCents, reorderLevel, categoryId, picture, color)
            VALUES (?, ?, ?, ?, ?, ?, ?)
        `).run(name, sku, priceCents, reorderLevel, categoryId, picture, color);
        const product = getProduct(db, Number(result.lastInsertRowid));
        response.status(201).json(productFromRow(product));
    });

    api.get("/products", (request, response) => {
        const archived = request.query.archived === "true";
        const products = db.prepare(`SELECT products.*, categories.name AS categoryName
            FROM products LEFT JOIN categories ON categories.id = products.categoryId
            WHERE products.archived = ? ORDER BY products.name COLLATE NOCASE, products.name`).all(archived ? 1 : 0);
        response.json(products.map(productFromRow));
    });

    api.patch("/products/:id", (request, response) => {
        const id = readId(request.params, "id");
        const changes = readChanges(request.body, productReaders);
        if (Object.hasOwn(changes, "categoryId")) assertCategoryExists(db, changes.categoryId);
        if (Object.hasOwn(changes, "sku")) {
            assertUniqueSku(db, changes.sku, id);
        }
        const updated = updateRow(db, "products", id, changes);
        if (!updated) {
            throw notFound("Product not found");
        }
        response.json(productFromRow(getProduct(db, id)));
    });

    api.get("/products/:id", (request, response) => {
        const id = readId(request.params, "id");
        const product = getProduct(db, id);
        if (!product) {
            throw notFound("Product not found");
        }
        response.json(productFromRow(product));
    });
}
