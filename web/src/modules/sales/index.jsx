import { useCallback, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { useLoad } from "../../hooks/use-load.js";
import { centsToText } from "../../format.js";

const columns = [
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
            <DataTable columns={columns} rows={sales ?? []} emptyText="No sales yet" />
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

export default { menu: { label: "Sales", to: "/sales", order: 40 }, routes: [{ path: "/sales", element: <SalesPage /> }] };
