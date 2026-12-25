import { useState } from "react";
import { request } from "../../api.js";
import BarChart from "../../components/BarChart.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import { centsToText } from "../../format.js";

export function ReportsPage() {
    const [products, setProducts] = useState(null);
    const [days, setDays] = useState(null);

    async function showReport(values) {
        if (!values.from) throw new Error("from is required");
        if (!values.to) throw new Error("to is required");
        const query = `?from=${encodeURIComponent(values.from)}&to=${encodeURIComponent(values.to)}`;
        const [nextProducts, nextDays] = await Promise.all([
            request("GET", `/reports/products${query}`),
            request("GET", `/reports/days${query}`),
        ]);
        setProducts(nextProducts);
        setDays(nextDays);
    }

    const columns = [
        { header: "Product", render: (product) => product.name },
        { header: "Sold", render: (product) => `${product.quantity} sold` },
        { header: "Total", render: (product) => centsToText(product.totalCents) },
    ];
    let productResults = null;
    if (products !== null) {
        productResults = products.length === 0
            ? <p>No sales in these dates</p>
            : <DataTable columns={columns} rows={products} emptyText="No sales in these dates" />;
    }

    return (
        <main>
            <h2>Reports</h2>
            <Form initialValues={{ from: "", to: "" }} submitLabel="Show report" onSubmit={showReport}>
                <>
                    <Field label="From" name="from" type="date" />
                    <Field label="To" name="to" type="date" />
                </>
            </Form>
            <section>
                <h3>Best sellers</h3>
                {productResults}
            </section>
            <section>
                <h3>Takings per day</h3>
                {days === null ? null : <BarChart label="Takings per day" items={days.map((day) => ({ label: day.date, value: day.totalCents }))} />}
            </section>
        </main>
    );
}

export default { menu: { label: "Reports", to: "/reports", order: 110 }, routes: [{ path: "/reports", element: <ReportsPage /> }] };
