import { conflict, notFound, badRequest } from "../../shared/errors.js";
import { readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS categories (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL COLLATE NOCASE UNIQUE
    )
`;

function categoryName(body) {
    const name = readText(body, "name");
    if (name.length > 30) {
        throw badRequest("name must be at most 30 characters");
    }
    return name;
}

function isUniqueViolation(error) {
    return error.code === "ERR_SQLITE_ERROR" && error.message.startsWith("UNIQUE constraint failed: categories.");
}

export function routes(api, db) {
    api.get("/categories", (_request, response) => {
        response.json(db.prepare(`
            SELECT categories.id, categories.name, COUNT(products.id) AS productCount
            FROM categories LEFT JOIN products ON products.categoryId = categories.id AND products.archived = 0
            GROUP BY categories.id ORDER BY categories.name COLLATE NOCASE, categories.name
        `).all());
    });

    api.post("/categories", (request, response) => {
        const name = categoryName(request.body);
        try {
            const result = db.prepare("INSERT INTO categories (name) VALUES (?)").run(name);
            response.status(201).json({ id: Number(result.lastInsertRowid), name });
        } catch (error) {
            if (!isUniqueViolation(error)) throw error;
            throw conflict("Category already exists");
        }
    });

    api.patch("/categories/:id", (request, response) => {
        const id = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM categories WHERE id = ?").get(id)) {
            throw notFound("Category not found");
        }
        const name = categoryName(request.body);
        try {
            db.prepare("UPDATE categories SET name = ? WHERE id = ?").run(name, id);
        } catch (error) {
            if (!isUniqueViolation(error)) throw error;
            throw conflict("Category already exists");
        }
        response.json({ id, name });
    });

    api.delete("/categories/:id", (request, response) => {
        const id = readId(request.params, "id");
        const result = db.prepare("DELETE FROM categories WHERE id = ?").run(id);
        if (result.changes === 0) throw notFound("Category not found");
        response.status(204).end();
    });
}
