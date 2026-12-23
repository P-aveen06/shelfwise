import { useCallback, useState } from "react";
import { Link } from "react-router";
import { request } from "../../api.js";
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

export default {
    menu: { label: "Customers", to: "/customers", order: 60 },
    routes: [{ path: "/customers", element: <CustomersPage /> }],
};
