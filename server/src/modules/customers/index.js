import { notFound } from "../../shared/errors.js";
import { readEmail, readId, readText } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS customers (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        email TEXT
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
}
