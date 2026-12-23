import { useCallback, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { useLoad } from "../../hooks/use-load.js";

const columns = [
    { header: "Product", render: (product) => product.name },
    { header: "On hand", render: (product) => `${product.onHand} on hand` },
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
            <DataTable columns={columns} rows={products} emptyText="No products to count" />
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

export default {
    menu: { label: "Stock", to: "/stock", order: 20 },
    routes: [{ path: "/stock", element: <StockPage /> }],
};
