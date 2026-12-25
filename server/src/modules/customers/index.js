import { badRequest, notFound } from "../../shared/errors.js";
import { readDate, readEmail, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS customers (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        email TEXT
    );
    CREATE TABLE IF NOT EXISTS customer_notes (
        id INTEGER PRIMARY KEY,
        customerId INTEGER NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
        date TEXT NOT NULL,
        text TEXT NOT NULL
    )
`;

export function routes(api, db) {
    api.post("/customers", (request, response) => {
        const name = readText(request.body, "name");
        const phone = readText(request.body, "phone");
        const email = readEmail(request.body, "email", { optional: true });
        const result = db.prepare(`
            INSERT INTO customers (name, phone, email)
            VALUES (?, ?, ?)
        `).run(name, phone, email);
        const customer = db.prepare("SELECT * FROM customers WHERE id = ?").get(Number(result.lastInsertRowid));
        response.status(201).json(customer);
    });

    api.get("/customers", (request, response) => {
        const query = typeof request.query.q === "string" ? request.query.q.trim() : "";
        const customers = query === ""
            ? db.prepare("SELECT * FROM customers ORDER BY name COLLATE NOCASE, name").all()
            : db.prepare("SELECT * FROM customers WHERE instr(lower(name), lower(?)) > 0 OR instr(lower(phone), lower(?)) > 0 ORDER BY name COLLATE NOCASE, name").all(query, query);
        response.json(customers);
    });

    api.get("/customers/:id", (request, response) => {
        const id = readId(request.params, "id");
        const customer = db.prepare("SELECT * FROM customers WHERE id = ?").get(id);
        if (!customer) {
            throw notFound("Customer not found");
        }
        response.json(customer);
    });

    api.post("/customers/:id/notes", (request, response) => {
        const customerId = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM customers WHERE id = ?").get(customerId)) {
            throw notFound("Customer not found");
        }
        const date = readDate(request.body, "date");
        const text = readText(request.body, "text");
        if (text.length > 300) {
            throw badRequest("text must be at most 300 characters");
        }
        const result = db.prepare("INSERT INTO customer_notes (customerId, date, text) VALUES (?, ?, ?)").run(customerId, date, text);
        response.status(201).json({ id: Number(result.lastInsertRowid), customerId, date, text });
    });

    api.get("/customers/:id/notes", (request, response) => {
        const customerId = readId(request.params, "id");
        if (!db.prepare("SELECT id FROM customers WHERE id = ?").get(customerId)) {
            throw notFound("Customer not found");
        }
        response.json(db.prepare("SELECT id, customerId, date, text FROM customer_notes WHERE customerId = ? ORDER BY date DESC, id DESC").all(customerId));
    });

    api.delete("/customers/:id/notes/:noteId", (request, response) => {
        const customerId = readId(request.params, "id");
        const noteId = readId(request.params, "noteId");
        if (!db.prepare("SELECT id FROM customers WHERE id = ?").get(customerId)) {
            throw notFound("Customer not found");
        }
        const result = db.prepare("DELETE FROM customer_notes WHERE id = ? AND customerId = ?").run(noteId, customerId);
        if (result.changes === 0) throw notFound("Note not found");
        response.status(204).end();
    });
}
