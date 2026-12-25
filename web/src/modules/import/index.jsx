import { useRef, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { useFormBinding } from "../../components/form-context.js";

function RowsField() {
    const field = useFormBinding("rows");
    return <div className="field"><label htmlFor="import-rows">Rows</label><textarea id="import-rows" name="rows" value={field.value ?? ""} onChange={(event) => field.onChange(event.target.value)} /></div>;
}

function ImportPage() {
    const [rows, setRows] = useState([]);
    const [actionError, setActionError] = useState(null);
    const [result, setResult] = useState(null);
    const latestRows = useRef("");

    async function check(values) {
        latestRows.current = values.rows;
        setActionError(null);
        setResult(null);
        const response = await request("POST", "/product-import/preview", { text: values.rows });
        setRows(response.rows);
    }

    async function add(values) {
        setActionError(null);
        setResult(null);
        const text = values.rows || latestRows.current;
        latestRows.current = text;
        const response = await request("POST", "/product-import", { text });
        setRows(response.rows);
        setResult(`Added ${response.addedCount}, skipped ${response.skippedCount}`);
    }

    const columns = [
        { header: "Line", render: (row) => row.line },
        { header: "Name", render: (row) => row.name || "" },
        { header: "SKU", render: (row) => row.sku || "" },
        { header: "Status", render: (row) => row.problem ? `Line ${row.line}: ${row.problem}` : "Ready to add" },
    ];

    return <main>
        <h2>Paste rows</h2>
        <Form initialValues={{ rows: "" }} submitLabel="Check rows" onSubmit={check}>
            <RowsField />
        </Form>
        <ActionButton onClick={() => add({ rows: document.getElementById("import-rows")?.value || latestRows.current })} onError={setActionError}>Add good rows</ActionButton>
        <Notice>{actionError?.message}</Notice>
        {result ? <p>{result}</p> : null}
        <DataTable columns={columns} rows={rows} emptyText="No rows checked" />
    </main>;
}

export default { menu: { label: "Paste rows", to: "/import", order: 150 }, routes: [{ path: "/import", element: <ImportPage /> }] };
