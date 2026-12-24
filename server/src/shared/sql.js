// Table and column names come from code, never from a request.
export function addMissingColumn(db, table, column, definition) {
    const exists = db.prepare("SELECT name FROM pragma_table_info(?) WHERE name = ?").get(table, column);
    if (!exists) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
    }
}

export function updateRow(db, table, id, changes) {
    const fields = Object.keys(changes);
    if (fields.length === 0) {
        return db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id);
    }
    const assignments = fields.map((field) => `${field} = ?`).join(", ");
    return db.prepare(`UPDATE ${table} SET ${assignments} WHERE id = ? RETURNING *`).get(...Object.values(changes), id);
}
