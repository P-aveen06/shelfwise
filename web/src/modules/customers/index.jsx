import { useCallback, useState } from "react";
import { Link, useParams } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { useLoad } from "../../hooks/use-load.js";

const columns = [
    { header: "Customer", render: (customer) => <Link to={`/customers/${customer.id}`}>{customer.name}</Link> },
    { header: "Phone", render: (customer) => customer.phone },
    { header: "Email", render: (customer) => customer.email },
];

function CustomersPage() {
    const loadCustomers = useCallback(() => request("GET", "/customers"), []);
    const { data, error, reload } = useLoad(loadCustomers, []);
    const [query, setQuery] = useState("");
    const customers = data ?? [];
    const needle = query.trim().toLowerCase();
    const filtered = customers.filter((customer) =>
        customer.name.toLowerCase().includes(needle) || customer.phone.toLowerCase().includes(needle));

    async function addCustomer(values) {
        await request("POST", "/customers", { name: values.name, phone: values.phone, email: values.email });
        reload();
    }

    return (
        <main>
            <h2>Customers</h2>
            <Notice>{error?.message}</Notice>
            <Field label="Find a customer" name="query" value={query} onChange={setQuery} />
            <DataTable columns={columns} rows={filtered} emptyText={needle && customers.length > 0 ? "No customers match" : "No customers yet"} />
            <Form initialValues={{ name: "", phone: "", email: "" }} submitLabel="Add customer" onSubmit={addCustomer}>
                <Field label="Customer name" name="name" />
                <Field label="Phone" name="phone" />
                <Field label="Email" name="email" />
            </Form>
        </main>
    );
}

function CustomerPage() {
    const { id } = useParams();
    const loadCustomer = useCallback(() => request("GET", `/customers/${id}`), [id]);
    const loadNotes = useCallback(() => request("GET", `/customers/${id}/notes`), [id]);
    const customerState = useLoad(loadCustomer, [loadCustomer]);
    const notesState = useLoad(loadNotes, [loadNotes]);
    const [deleteError, setDeleteError] = useState(null);
    const notes = [...(notesState.data ?? [])].sort((left, right) => right.date.localeCompare(left.date));

    async function addNote(values) {
        await request("POST", `/customers/${id}/notes`, { date: values.date, text: values.text });
        notesState.reload();
    }

    async function deleteNote(note) {
        setDeleteError(null);
        await request("DELETE", `/customers/${id}/notes/${note.id}`);
        notesState.reload();
    }

    const noteColumns = [
        { header: "Date", render: (note) => note.date },
        { header: "Note", render: (note) => note.text },
    ];

    if (!customerState.data) return <main><Notice>{customerState.error?.message}</Notice></main>;
    return (
        <main>
            <h2>{customerState.data.name}</h2>
            <p>{customerState.data.phone}</p>
            {customerState.data.email ? <p>{customerState.data.email}</p> : null}
            <Notice>{customerState.error?.message}</Notice>
            <Notice>{notesState.error?.message}</Notice>
            <Notice>{deleteError?.message}</Notice>
            <DataTable columns={noteColumns} rows={notes} emptyText="No notes yet" />
            {notes.map((note) => (
                <ActionButton key={note.id} variant="danger" onClick={() => deleteNote(note)} onError={setDeleteError}>
                    Delete note {note.date}
                </ActionButton>
            ))}
            <Form initialValues={{ date: "", text: "" }} submitLabel="Add note" onSubmit={addNote}>
                <Field label="Note date" name="date" type="date" />
                <Field label="Note text" name="text" />
            </Form>
        </main>
    );
}

export default {
    menu: { label: "Customers", to: "/customers", order: 60 },
    routes: [{ path: "/customers", element: <CustomersPage /> }, { path: "/customers/:id", element: <CustomerPage /> }],
};
