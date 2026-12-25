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
    { header: "Product", render: (product) => <Link to={`/stock/${product.productId}`}>{product.name}</Link> },
    { header: "On hand", render: (product) => `${product.onHand} on hand` },
    { header: "Status", render: (product) => product.onHand <= product.reorderLevel ? "Running low" : "" },
];

const movementColumns = [
    { header: "Type", render: (movement) => movement.type },
    { header: "Quantity", render: (movement) => movement.quantity },
    { header: "Note", render: (movement) => movement.note || "No note" },
    { header: "Balance", render: (movement) => `Balance ${movement.balance}` },
];

function StockPage() {
    const loadStock = useCallback(() => request("GET", "/stock"), []);
    const { data, error, reload } = useLoad(loadStock, []);
    const products = data ?? [];
    const [movementError, setMovementError] = useState(null);

    async function move(values, type) {
        setMovementError(null);
        const product = products.find((item) => item.name.toLowerCase() === values.product.trim().toLowerCase());
        if (!product) throw new Error("No product with that name");
        await request("POST", `/products/${product.productId}/movements`, {
            type,
            quantity: Number(values.quantity),
            note: values.note,
        });
        reload();
    }

    return (
        <main>
            <h2>Stock</h2>
            <Notice>{error?.message}</Notice>
            <Notice>{movementError?.message}</Notice>
            <DataTable columns={columns} rows={products} emptyText="No products to count" emptyHint="Add what you sell first. Then you count it here." />
            <Form initialValues={{ product: "", quantity: "", note: "" }} submitLabel="Stock in" onSubmit={(values) => move(values, "in")}>
                {(values) => (
                    <>
                        <Field label="Product" name="product" suggestions={products.length ? products.map((product) => product.name) : undefined} />
                        <Field label="Quantity" name="quantity" inputMode="numeric" />
                        <Field label="Movement note" name="note" />
                        <ActionButton onClick={() => move(values, "out")} onError={setMovementError}>Stock out</ActionButton>
                    </>
                )}
            </Form>
        </main>
    );
}

function StockHistoryPage() {
    const { id } = useParams();
    const loadHistory = useCallback(async () => {
        const [product, movements] = await Promise.all([
            request("GET", `/products/${id}`),
            request("GET", `/products/${id}/movements`),
        ]);
        return { product, movements };
    }, [id]);
    const { data, error } = useLoad(loadHistory, [loadHistory]);
    const movements = [...(data?.movements ?? [])].sort((first, second) => second.id - first.id);

    return (
        <main>
            {data ? <h2>{data.product.name}</h2> : null}
            <Notice>{error?.message}</Notice>
            <DataTable columns={movementColumns} rows={movements} emptyText="No movements yet" />
        </main>
    );
}

export default {
    menu: { label: "Stock", to: "/stock", order: 20 },
    routes: [{ path: "/stock", element: <StockPage /> }, { path: "/stock/:id", element: <StockHistoryPage /> }],
};
