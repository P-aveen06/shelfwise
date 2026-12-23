import { useCallback, useState } from "react";
import { request } from "../../api.js";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { useLoad } from "../../hooks/use-load.js";

const columns = [
    { header: "Supplier", render: (supplier) => supplier.name },
    { header: "Email", render: (supplier) => supplier.email },
    { header: "Phone", render: (supplier) => supplier.phone },
];

function SuppliersPage() {
    const loadSuppliers = useCallback(() => request("GET", "/suppliers"), []);
    const { data, error, reload } = useLoad(loadSuppliers, []);
    const [query, setQuery] = useState("");
    const suppliers = data ?? [];
    const filtered = suppliers.filter((supplier) => supplier.name.toLowerCase().includes(query.trim().toLowerCase()));

    async function addSupplier(values) {
        await request("POST", "/suppliers", {
            name: values.name,
            email: values.email,
            phone: values.phone,
        });
        reload();
    }

    return (
        <main>
            <h2>Suppliers</h2>
            <Notice>{error?.message}</Notice>
            <Field label="Find a supplier" name="query" value={query} onChange={setQuery} />
            <DataTable columns={columns} rows={filtered} emptyText={query.trim() && suppliers.length > 0 ? "No suppliers match" : "No suppliers yet"} />
            <Form initialValues={{ name: "", email: "", phone: "" }} submitLabel="Add supplier" onSubmit={addSupplier}>
                <Field label="Supplier name" name="name" />
                <Field label="Email" name="email" />
                <Field label="Phone" name="phone" />
            </Form>
        </main>
    );
}

export default {
    menu: { label: "Suppliers", to: "/suppliers", order: 30 },
    routes: [{ path: "/suppliers", element: <SuppliersPage /> }],
};
