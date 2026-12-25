import { readText, readWholeNumber } from "../../shared/validation.js";

function rowProblem(db, name, sku, price, reorderLevel, seenSkus) {
    if (db.prepare("SELECT id FROM products WHERE lower(sku) = lower(?)").get(sku)) {
        return "SKU already in use";
    }
    if (seenSkus.has(sku.toLocaleLowerCase())) {
        return "SKU already in use";
    }
    const priceCents = Number(price) * 100;
    if (price.trim() === "" || !Number.isFinite(priceCents) || !Number.isSafeInteger(priceCents) || priceCents < 0) {
        return "Price is not a number";
    }
    const level = Number(reorderLevel);
    if (reorderLevel.trim() === "" || !Number.isSafeInteger(level) || level < 0) {
        return "Reorder level is not a whole number";
    }
    return null;
}

export function routes(api, db) {
    api.post("/product-import/preview", (request, response) => {
        readText(request.body, "text");
        const text = request.body.text;
        const seenSkus = new Set();
        const rows = [];
        let line = 0;
        for (const rawLine of text.split(/\r?\n/)) {
            line += 1;
            if (rawLine.trim() === "") continue;
            const values = rawLine.split(",").map((value) => value.trim());
            if (values.length !== 4) {
                rows.push({ line, problem: "Needs 4 values" });
                continue;
            }
            let name;
            let sku;
            try {
                name = readText({ name: values[0] }, "name");
            } catch {
                rows.push({ line, problem: "Name is missing" });
                continue;
            }
            try {
                sku = readText({ sku: values[1] }, "sku");
            } catch {
                rows.push({ line, problem: "SKU is missing" });
                continue;
            }
            const problem = rowProblem(db, name, sku, values[2], values[3], seenSkus);
            if (problem) {
                rows.push({ line, problem });
                continue;
            }
            const priceCents = Math.round(Number(values[2]) * 100);
            const reorderLevel = readWholeNumber({ level: Number(values[3]) }, "level", { min: 0 });
            seenSkus.add(sku.toLocaleLowerCase());
            rows.push({ line, name, sku, priceCents, reorderLevel, problem: null });
        }
        response.json({ rows });
    });
}
