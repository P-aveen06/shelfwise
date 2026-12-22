import { badRequest, conflict, notFound } from "../../shared/errors.js";
import { readChanges, readEmail, readId, readText } from "../../shared/validation.js";
import { updateRow } from "../../shared/sql.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS suppliers (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        email TEXT,
        phone TEXT
    )
`;

function assertUniqueName(db, name, id) {
    const existing = db.prepare("SELECT id FROM suppliers WHERE lower(name) = lower(?) AND id != COALESCE(?, -1)").get(name, id ?? null);
    if (existing) {
        throw conflict("Supplier already exists");
    }
}

const supplierReaders = {
    name: readText,
    email: (body, field) => readEmail(body, field, { optional: true }),
    phone: (body, field) => readText(body, field, { optional: true }),
};

export function routes(api, db) {
    api.post("/suppliers", (request, response) => {
        const name = readText(request.body, "name");
        const email = readEmail(request.body, "email", { optional: true });
        const phone = readText(request.body, "phone", { optional: true });
        if (phone !== null && typeof phone !== "string") {
            throw badRequest("phone must be text");
        }
        assertUniqueName(db, name);
        const result = db.prepare(`
            INSERT INTO suppliers (name, email, phone)
            VALUES (?, ?, ?)
        `).run(name, email, phone);
        const supplier = db.prepare("SELECT * FROM suppliers WHERE id = ?").get(Number(result.lastInsertRowid));
        response.status(201).json(supplier);
    });

    api.get("/suppliers", (request, response) => {
        const query = typeof request.query.q === "string" ? request.query.q.trim() : "";
        const suppliers = query === ""
            ? db.prepare("SELECT * FROM suppliers ORDER BY name COLLATE NOCASE, name").all()
            : db.prepare("SELECT * FROM suppliers WHERE instr(lower(name), lower(?)) > 0 ORDER BY name COLLATE NOCASE, name").all(query);
        response.json(suppliers);
    });

    api.patch("/suppliers/:id", (request, response) => {
        const id = readId(request.params, "id");
        const changes = readChanges(request.body, supplierReaders);
        if (Object.hasOwn(changes, "name")) {
            assertUniqueName(db, changes.name, id);
        }
        const supplier = updateRow(db, "suppliers", id, changes);
        if (!supplier) {
            throw notFound("Supplier not found");
        }
        response.json(supplier);
    });

    api.get("/suppliers/:id", (request, response) => {
        const id = readId(request.params, "id");
        const supplier = db.prepare("SELECT * FROM suppliers WHERE id = ?").get(id);
        if (!supplier) {
            throw notFound("Supplier not found");
        }
        response.json(supplier);
    });
}
