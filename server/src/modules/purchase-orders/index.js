import { badRequest, conflict, notFound } from "../../shared/errors.js";
import { readId, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS purchase_orders (
        id INTEGER PRIMARY KEY,
        supplierId INTEGER NOT NULL REFERENCES suppliers(id),
        status TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS purchase_order_lines (
        id INTEGER PRIMARY KEY,
        orderId INTEGER NOT NULL REFERENCES purchase_orders(id),
        productId INTEGER NOT NULL REFERENCES products(id),
        name TEXT NOT NULL,
        quantity INTEGER NOT NULL,
        costCents INTEGER NOT NULL
    )
`;

function getLines(db, orderId) {
    return db.prepare(`
        SELECT productId, name, quantity, costCents
        FROM purchase_order_lines WHERE orderId = ? ORDER BY id
    `).all(orderId).map((line) => ({ ...line, productId: Number(line.productId) }));
}

function getOrder(db, id) {
    const row = db.prepare(`
        SELECT po.id, po.supplierId, s.name AS supplierName, po.status,
            COALESCE(SUM(pol.quantity * pol.costCents), 0) AS totalCents
        FROM purchase_orders po JOIN suppliers s ON s.id = po.supplierId
        LEFT JOIN purchase_order_lines pol ON pol.orderId = po.id
        WHERE po.id = ? GROUP BY po.id
    `).get(id);
    if (!row) return undefined;
    return { ...row, id: Number(row.id), supplierId: Number(row.supplierId), totalCents: Number(row.totalCents), lines: getLines(db, id) };
}

export function routes(api, db) {
    api.get("/purchase-orders", (_request, response) => {
        const rows = db.prepare(`
            SELECT po.id, po.supplierId, s.name AS supplierName, po.status,
                COALESCE(SUM(pol.quantity * pol.costCents), 0) AS totalCents
            FROM purchase_orders po JOIN suppliers s ON s.id = po.supplierId
            LEFT JOIN purchase_order_lines pol ON pol.orderId = po.id
            GROUP BY po.id ORDER BY po.id DESC
        `).all();
        response.json(rows.map((row) => ({ ...row, id: Number(row.id), supplierId: Number(row.supplierId), totalCents: Number(row.totalCents) })));
    });

    api.get("/purchase-orders/:id", (request, response) => {
        const id = readId(request.params, "id");
        const order = getOrder(db, id);
        if (!order) throw notFound("Order not found");
        response.json(order);
    });

    api.post("/purchase-orders/:id/send", (request, response) => {
        const id = readId(request.params, "id");
        const order = db.prepare("SELECT status FROM purchase_orders WHERE id = ?").get(id);
        if (!order) throw notFound("Order not found");
        if (order.status !== "draft") throw conflict("Only a draft can be sent");
        db.prepare("UPDATE purchase_orders SET status = 'sent' WHERE id = ?").run(id);
        response.json({ status: "sent" });
    });

    api.post("/purchase-orders/:id/receive", (request, response) => {
        const id = readId(request.params, "id");
        const order = db.prepare("SELECT status FROM purchase_orders WHERE id = ?").get(id);
        if (!order) throw notFound("Order not found");
        if (order.status !== "sent") throw conflict("Only a sent order can be received");
        const lines = getLines(db, id);
        db.exec("BEGIN IMMEDIATE");
        try {
            for (const line of lines) {
                const current = db.prepare("SELECT balance FROM stock_movements WHERE productId = ? ORDER BY id DESC LIMIT 1").get(line.productId)?.balance ?? 0;
                db.prepare("INSERT INTO stock_movements (productId, type, quantity, note, balance) VALUES (?, 'in', ?, ?, ?)")
                    .run(line.productId, line.quantity, `Order ${id}`, current + line.quantity);
            }
            db.prepare("UPDATE purchase_orders SET status = 'received' WHERE id = ?").run(id);
            db.exec("COMMIT");
            response.json({ status: "received" });
        } catch (error) {
            db.exec("ROLLBACK");
            throw error;
        }
    });

    api.post("/purchase-orders", (request, response) => {
        const supplierId = readId({ id: String(request.body?.supplierId) }, "id");
        const rawLines = request.body?.lines;
        if (!Array.isArray(rawLines) || rawLines.length === 0) throw badRequest("Add at least one line");
        const lines = rawLines.map((line) => ({
            productId: readId({ id: String(line?.productId) }, "id"),
            quantity: readWholeNumber(line, "quantity", { min: 1 }),
            costCents: readWholeNumber(line, "costCents", { min: 0 }),
        }));
        const supplier = db.prepare("SELECT id FROM suppliers WHERE id = ?").get(supplierId);
        if (!supplier) throw notFound("Supplier not found");
        const prepared = lines.map((line) => {
            const product = db.prepare("SELECT id, name FROM products WHERE id = ?").get(line.productId);
            if (!product) throw notFound("Product not found");
            return { ...line, name: product.name };
        });

        db.exec("BEGIN IMMEDIATE");
        try {
            const result = db.prepare("INSERT INTO purchase_orders (supplierId, status) VALUES (?, 'draft')").run(supplierId);
            const id = Number(result.lastInsertRowid);
            for (const line of prepared) {
                db.prepare(`INSERT INTO purchase_order_lines (orderId, productId, name, quantity, costCents)
                    VALUES (?, ?, ?, ?, ?)`).run(id, line.productId, line.name, line.quantity, line.costCents);
            }
            db.exec("COMMIT");
            response.status(201).json(getOrder(db, id));
        } catch (error) {
            db.exec("ROLLBACK");
            throw error;
        }
    });
}
