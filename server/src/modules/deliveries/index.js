import { conflict, notFound } from "../../shared/errors.js";
import { readDate, readId, readText, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS deliveries (
        id INTEGER PRIMARY KEY,
        sender TEXT NOT NULL,
        expectedOn TEXT NOT NULL,
        boxes INTEGER NOT NULL,
        arrivedOn TEXT
    )
`;

export function routes(api, db) {
    api.get("/deliveries/open", (request, response) => {
        const on = readDate(request.query, "on");
        const rows = db.prepare(`
            SELECT id, sender, expectedOn, boxes
            FROM deliveries
            WHERE arrivedOn IS NULL
            ORDER BY expectedOn ASC, id ASC
        `).all();
        const onTime = Date.parse(`${on}T00:00:00Z`);
        response.json(rows.map((row) => ({
            id: Number(row.id),
            sender: row.sender,
            expectedOn: row.expectedOn,
            boxes: Number(row.boxes),
            daysLate: Math.max(0, (onTime - Date.parse(`${row.expectedOn}T00:00:00Z`)) / 86400000),
        })));
    });

    api.get("/deliveries", (_request, response) => {
        const rows = db.prepare(`
            SELECT id, sender, expectedOn, boxes, arrivedOn
            FROM deliveries ORDER BY expectedOn ASC, id ASC
        `).all();
        response.json(rows.map((row) => ({ ...row, id: Number(row.id), boxes: Number(row.boxes) })));
    });

    api.post("/deliveries", (request, response) => {
        const sender = readText(request.body, "sender");
        const expectedOn = readDate(request.body, "expectedOn");
        const boxes = readWholeNumber(request.body, "boxes", { min: 1 });
        const result = db.prepare("INSERT INTO deliveries (sender, expectedOn, boxes) VALUES (?, ?, ?)")
            .run(sender, expectedOn, boxes);
        response.status(201).json({ id: Number(result.lastInsertRowid), sender, expectedOn, boxes, arrivedOn: null });
    });

    api.post("/deliveries/:id/arrive", (request, response) => {
        const id = readId(request.params, "id");
        const arrivedOn = readDate(request.body, "arrivedOn");
        const delivery = db.prepare("SELECT expectedOn, arrivedOn FROM deliveries WHERE id = ?").get(id);
        if (!delivery) throw notFound("Delivery not found");
        if (delivery.arrivedOn !== null) throw conflict("Delivery already arrived");
        db.prepare("UPDATE deliveries SET arrivedOn = ? WHERE id = ?").run(arrivedOn, id);
        const daysLate = Math.max(0, (Date.parse(`${arrivedOn}T00:00:00Z`) - Date.parse(`${delivery.expectedOn}T00:00:00Z`)) / 86400000);
        response.json({ arrivedOn, daysLate });
    });
}
