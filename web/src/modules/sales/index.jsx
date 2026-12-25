import { useCallback, useState } from "react";
import { Link, useParams } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { useLoad } from "../../hooks/use-load.js";
import { centsToText } from "../../format.js";

const columns = [
    { header: "Sale", render: (sale) => <Link to={`/sales/${sale.id}`}>Sale {sale.id}</Link> },
    { header: "Date", render: (sale) => sale.soldOn },
    { header: "Items", render: (sale) => sale.itemCount },
    { header: "Total", render: (sale) => centsToText(sale.totalCents) },
];

function SalesPage() {
    const loadSales = useCallback(() => request("GET", "/sales"), []);
    const loadProducts = useCallback(() => request("GET", "/products"), []);
    const { data: sales, error: salesError, reload } = useLoad(loadSales, []);
    const { data: products, error: productsError } = useLoad(loadProducts, []);
    const [lines, setLines] = useState([]);
    const [lineError, setLineError] = useState(null);
    const [saveError, setSaveError] = useState(null);
    const [soldOn, setSoldOn] = useState("");
    const [summary, setSummary] = useState(null);

    function addLine(values) {
        const product = (products ?? []).find((item) => item.name.toLowerCase() === values.product.trim().toLowerCase());
        if (!product) throw new Error("Choose a product");
        const quantity = Number(values.quantity);
        if (!Number.isInteger(quantity) || quantity < 1) throw new Error("Quantity must be a whole number of at least 1");
        setLines((current) => [...current, { productId: product.id, name: product.name, quantity }]);
    }

    async function save() {
        setSaveError(null);
        if (!lines.length) { setSaveError(new Error("Add at least one line")); return; }
        try {
            await request("POST", "/sales", { soldOn, lines: lines.map(({ productId, quantity }) => ({ productId, quantity })) });
            setLines([]);
            setSoldOn("");
            reload();
        } catch (error) {
            setSaveError(error);
        }
    }

    const lineColumns = [
        { header: "Sale line", render: (line) => `${line.quantity} x ${line.name}` },
        { header: "Action", render: (line) => <ActionButton variant="danger" onClick={() => setLines((current) => current.filter((candidate) => candidate !== line))}>Remove {line.name}</ActionButton> },
    ];

    return (
        <main>
            <h2>Sales</h2>
            <Notice>{salesError?.message}</Notice>
            <Notice>{productsError?.message}</Notice>
            <DataTable columns={columns} rows={sales ?? []} emptyText="No sales yet" emptyHint="Pick a product below, add it as a line and save the sale." />
            <Form initialValues={{ from: "", to: "" }} submitLabel="Show totals" onSubmit={async ({ from, to }) => {
                const totals = await request("GET", `/sales/summary?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`);
                setSummary(totals);
            }}>
                <><Field label="From" name="from" type="date" /><Field label="To" name="to" type="date" /></>
            </Form>
            {summary ? <p>{summary.saleCount} {summary.saleCount === 1 ? "sale" : "sales"}. Takings: {centsToText(summary.totalCents)}</p> : null}
            <Field label="Sale date" name="soldOn" value={soldOn} onChange={setSoldOn} />
            <Form initialValues={{ product: "", quantity: "" }} submitLabel="Add line" onSubmit={async (values) => { setLineError(null); addLine(values); }}>
                {() => <>
                    <Field label="Product" name="product" suggestions={products?.length ? products.map((product) => product.name) : undefined} />
                    <Field label="Quantity" name="quantity" inputMode="numeric" />
                    <Notice>{lineError?.message}</Notice>
                    <DataTable columns={lineColumns} rows={lines} emptyText="No lines added" />
                </>}
            </Form>
            <Notice>{saveError?.message}</Notice>
            <ActionButton variant="primary" onClick={save} onError={setSaveError}>Save sale</ActionButton>
        </main>
    );
}

function SaleDetailPage() {
    const { id } = useParams();
    const loadSale = useCallback(() => request("GET", `/sales/${id}`), [id]);
    const { data: sale, error } = useLoad(loadSale, [id]);
    const lineColumns = [
        { header: "Sale line", render: (line) => `${line.quantity} x ${line.name}` },
        { header: "Price", render: (line) => centsToText(line.quantity * line.priceCents) },
    ];
    return <main><h2>Sale {id}</h2><Notice>{error?.message}</Notice>{sale ? <><p>{sale.soldOn}</p><DataTable columns={lineColumns} rows={sale.lines} emptyText="No lines" />{sale.discountCode ? <p>Code {sale.discountCode}: -{centsToText(sale.discountCents)}</p> : null}<p>Total: {centsToText(sale.totalCents)}</p></> : null}<Link to="/sales">Back to sales</Link></main>;
}

export default { menu: { label: "Sales", to: "/sales", order: 40 }, routes: [{ path: "/sales", element: <SalesPage /> }, { path: "/sales/:id", element: <SaleDetailPage /> }] };
