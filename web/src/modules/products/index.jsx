import { useCallback } from "react";
import { request } from "../../api.js";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { useLoad } from "../../hooks/use-load.js";
import { centsToText, textToCents } from "../../format.js";

const columns = [
    { header: "Product", render: (product) => product.name },
    { header: "SKU", render: (product) => product.sku },
    { header: "Price", render: (product) => centsToText(product.priceCents) },
    { header: "Reorder level", render: (product) => product.reorderLevel },
];

function ProductsPage() {
    const loadProducts = useCallback(() => request("GET", "/products"), []);
    const { data, error, reload } = useLoad(loadProducts, []);

    async function addProduct(values) {
        await request("POST", "/products", {
            name: values.name,
            sku: values.sku,
            priceCents: textToCents(values.price),
            reorderLevel: Number(values.reorderLevel),
        });
        reload();
    }

    return (
        <main>
            <h2>Products</h2>
            <Notice>{error?.message}</Notice>
            <DataTable columns={columns} rows={data ?? []} emptyText="No products yet" />
            <Form initialValues={{ name: "", sku: "", price: "", reorderLevel: "" }} submitLabel="Add product" onSubmit={addProduct}>
                <Field label="Product name" name="name" />
                <Field label="SKU" name="sku" />
                <Field label="Price" name="price" inputMode="decimal" />
                <Field label="Reorder level" name="reorderLevel" inputMode="numeric" />
            </Form>
        </main>
    );
}

export default {
    menu: { label: "Products", to: "/products", order: 10 },
    routes: [{ path: "/products", element: <ProductsPage /> }],
};
