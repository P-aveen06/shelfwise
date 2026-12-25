import { conflict, notFound } from "../../shared/errors.js";
import { readDate, readId, readText, readWholeNumber } from "../../shared/validation.js";

export const tables = `
    CREATE TABLE IF NOT EXISTS gift_cards (
        id INTEGER PRIMARY KEY,
        buyer TEXT NOT NULL,
        amountCents INTEGER NOT NULL,
        soldOn TEXT NOT NULL,
        leftCents INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS gift_card_uses (
        id INTEGER PRIMARY KEY,
        giftCardId INTEGER NOT NULL REFERENCES gift_cards(id),
        amountCents INTEGER NOT NULL,
        usedOn TEXT NOT NULL,
        leftCents INTEGER NOT NULL
    )
`;

function cardWithNumber(card) {
    return { ...card, number: `GC-${String(card.id).padStart(4, "0")}` };
}

export function routes(api, db) {
    api.post("/gift-cards", (request, response) => {
        const buyer = readText(request.body, "buyer");
        const amountCents = readWholeNumber(request.body, "amountCents", { min: 500, max: 50000 });
        const soldOn = readDate(request.body, "soldOn");
        const result = db.prepare(`
            INSERT INTO gift_cards (buyer, amountCents, soldOn, leftCents)
            VALUES (?, ?, ?, ?)
        `).run(buyer, amountCents, soldOn, amountCents);
        const card = db.prepare("SELECT * FROM gift_cards WHERE id = ?").get(Number(result.lastInsertRowid));
        response.status(201).json(cardWithNumber(card));
    });

    api.get("/gift-cards", (_request, response) => {
        response.json(db.prepare("SELECT * FROM gift_cards ORDER BY id DESC").all().map(cardWithNumber));
    });

    api.get("/gift-cards/:id", (request, response) => {
        const id = readId(request.params, "id");
        const card = db.prepare("SELECT * FROM gift_cards WHERE id = ?").get(id);
        if (!card) throw notFound("Gift card not found");
        response.json(cardWithNumber(card));
    });

    api.post("/gift-cards/:id/uses", (request, response) => {
        const id = readId(request.params, "id");
        const amountCents = readWholeNumber(request.body, "amountCents", { min: 1 });
        const usedOn = readDate(request.body, "usedOn");
        db.exec("BEGIN IMMEDIATE");
        try {
            const card = db.prepare("SELECT leftCents FROM gift_cards WHERE id = ?").get(id);
            if (!card) throw notFound("Gift card not found");
            if (amountCents > card.leftCents) throw conflict("Not enough left on this card");
            const leftCents = card.leftCents - amountCents;
            db.prepare("UPDATE gift_cards SET leftCents = ? WHERE id = ?").run(leftCents, id);
            const result = db.prepare(`
                INSERT INTO gift_card_uses (giftCardId, amountCents, usedOn, leftCents)
                VALUES (?, ?, ?, ?)
            `).run(id, amountCents, usedOn, leftCents);
            db.exec("COMMIT");
            response.status(201).json({ id: Number(result.lastInsertRowid), amountCents, usedOn, leftCents });
        } catch (error) {
            db.exec("ROLLBACK");
            throw error;
        }
    });

    api.get("/gift-cards/:id/uses", (request, response) => {
        const id = readId(request.params, "id");
        const card = db.prepare("SELECT id FROM gift_cards WHERE id = ?").get(id);
        if (!card) throw notFound("Gift card not found");
        const uses = db.prepare(`
            SELECT id, amountCents, usedOn, leftCents
            FROM gift_card_uses WHERE giftCardId = ? ORDER BY id ASC
        `).all(id);
        response.json(uses.map((use) => ({
            id: Number(use.id), amountCents: Number(use.amountCents), usedOn: use.usedOn, leftCents: Number(use.leftCents),
        })));
    });
}
