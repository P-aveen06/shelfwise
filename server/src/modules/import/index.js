import { readText, readWholeNumber } from "../../shared/validation.js";

function parsedRow(db, rawLine, line, seenSkus) {
    const values = rawLine.split(",").map((value) => value.trim());
    if (values.length !== 4) return { line, problem: "Needs 4 values" };

    let name;
    try {
        name = readText({ name: values[0] }, "name");
    } catch {
        return { line, problem: "Name is missing" };
    }
    let sku;
    try {
        sku = readText({ sku: values[1] }, "sku");
    } catch {
        return { line, problem: "SKU is missing" };
    }
    const normalizedSku = sku.toLocaleLowerCase();
    if (db.prepare("SELECT id FROM products WHERE lower(sku) = lower(?)").get(sku) || seenSkus.has(normalizedSku)) {
        return { line, problem: "SKU already in use" };
    }

    const rawPriceCents = Number(values[2]) * 100;
    let priceCents;
    try {
        if (values[2] === "" || !Number.isFinite(rawPriceCents)) throw new Error();
        priceCents = readWholeNumber({ priceCents: Math.round(rawPriceCents) }, "priceCents", { min: 0 });
        if (!Number.isSafeInteger(rawPriceCents)) throw new Error();
    } catch {
        return { line, problem: "Price is not a number" };
    }

    let reorderLevel;
    try {
        if (values[3] === "") throw new Error();
        reorderLevel = readWholeNumber({ reorderLevel: Number(values[3]) }, "reorderLevel", { min: 0 });
    } catch {
        return { line, problem: "Reorder level is not a whole number" };
    }
    seenSkus.add(normalizedSku);
    return { line, name, sku, priceCents, reorderLevel, problem: null };
}

function parseRows(db, text) {
    const seenSkus = new Set();
    const rows = [];
    text.split(/\r?\n/).forEach((rawLine, index) => {
        if (rawLine.trim() !== "") rows.push(parsedRow(db, rawLine, index + 1, seenSkus));
    });
    return rows;
}

export function routes(api, db) {
    api.post("/product-import/preview", (request, response) => {
        readText(request.body, "text");
        response.json({ rows: parseRows(db, request.body.text) });
    });

    api.post("/product-import", (request, response) => {
        readText(request.body, "text");
        const rows = parseRows(db, request.body.text);
        const insert = db.prepare("INSERT INTO products (name, sku, priceCents, reorderLevel) VALUES (?, ?, ?, ?)");
        let addedCount = 0;
        for (const row of rows) {
            if (row.problem !== null) continue;
            insert.run(row.name, row.sku, row.priceCents, row.reorderLevel);
            addedCount += 1;
        }
        response.json({ addedCount, skippedCount: rows.length - addedCount, rows });
    });
}
