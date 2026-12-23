import { useCallback, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { useLoad } from "../../hooks/use-load.js";

const columns = [
    { header: "Supplier", render: (supplier) => <Link to={`/suppliers/${supplier.id}`}>{supplier.name}</Link> },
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

function SupplierPage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const loadSupplier = useCallback(() => request("GET", `/suppliers/${id}`), [id]);
    const { data, error, reload } = useLoad(loadSupplier, [loadSupplier]);
    const [saved, setSaved] = useState(false);

    async function save(values) {
        setSaved(false);
        await request("PATCH", `/suppliers/${id}`, {
            name: values.name,
            email: values.email,
            phone: values.phone,
        });
        reload();
        setSaved(true);
    }

    if (!data) return <main><Notice>{error?.message}</Notice></main>;
    const initialValues = { name: data.name, email: data.email, phone: data.phone };
    return (
        <main>
            <h2>{data.name}</h2>
            <Notice>{error?.message}</Notice>
            <Form key={`${data.id}-${data.name}-${data.email}-${data.phone}`} initialValues={initialValues} submitLabel="Save changes" onSubmit={save}>
                {(values) => (
                    <>
                        <p>{values.name}</p>
                        <Field label="Supplier name" name="name" />
                        <p>{values.email}</p>
                        <Field label="Email" name="email" />
                        <p>{values.phone}</p>
                        <Field label="Phone" name="phone" />
                    </>
                )}
            </Form>
            {saved ? <p>Saved</p> : null}
            <ActionButton onClick={() => navigate("/suppliers")} onError={() => {}}>Return to suppliers</ActionButton>
        </main>
    );
}

export default {
    menu: { label: "Suppliers", to: "/suppliers", order: 30 },
    routes: [{ path: "/suppliers", element: <SuppliersPage /> }, { path: "/suppliers/:id", element: <SupplierPage /> }],
};
