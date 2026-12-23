import { useCallback, useState } from "react";
import { Link, useParams } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { useLoad } from "../../hooks/use-load.js";
import { centsToText, textToCents } from "../../format.js";

const columns = [
    { header: "Product", render: (product) => <Link to={`/products/${product.id}`}>{product.name}</Link> },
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
            <DataTable columns={columns} rows={data ?? []} emptyText="No products yet" emptyHint="Add your first product with the form below." />
            <Form initialValues={{ name: "", sku: "", price: "", reorderLevel: "" }} submitLabel="Add product" onSubmit={addProduct}>
                <Field label="Product name" name="name" />
                <Field label="SKU" name="sku" />
                <Field label="Price" name="price" inputMode="decimal" />
                <Field label="Reorder level" name="reorderLevel" inputMode="numeric" />
            </Form>
        </main>
    );
}

function ProductPage() {
    const { id } = useParams();
    const loadProduct = useCallback(() => request("GET", `/products/${id}`), [id]);
    const { data, error, reload } = useLoad(loadProduct, [loadProduct]);
    const [actionError, setActionError] = useState(null);
    const [saved, setSaved] = useState(false);

    async function save(values) {
        setSaved(false);
        const product = await request("PATCH", `/products/${id}`, {
            name: values.name,
            sku: values.sku,
            priceCents: textToCents(values.price),
            reorderLevel: Number(values.reorderLevel),
        });
        reload();
        return product;
    }

    async function setArchived(archived) {
        setActionError(null);
        await request("PATCH", `/products/${id}`, { archived });
        reload();
    }

    if (!data) return <main><Notice>{error?.message}</Notice></main>;
    const initialValues = { name: data.name, sku: data.sku, price: centsToText(data.priceCents), reorderLevel: String(data.reorderLevel) };
    return (
        <main>
            <h2>{data.name}</h2>
            <Notice>{error?.message}</Notice>
            <Notice>{actionError?.message}</Notice>
            {data.archived ? <p>This product is archived</p> : null}
            <Form key={`${data.id}-${data.name}-${data.sku}-${data.priceCents}-${data.reorderLevel}`} initialValues={initialValues} submitLabel="Save changes" onSubmit={async (values) => { await save(values); setSaved(true); }}>
                <Field label="Product name" name="name" />
                <Field label="SKU" name="sku" />
                <Field label="Price" name="price" inputMode="decimal" />
                <Field label="Reorder level" name="reorderLevel" inputMode="numeric" />
            </Form>
            {saved ? <p>Saved</p> : null}
            {data.archived
                ? <ActionButton onClick={() => setArchived(false)} onError={setActionError}>Restore product</ActionButton>
                : <ActionButton variant="danger" onClick={() => setArchived(true)} onError={setActionError}>Archive product</ActionButton>}
        </main>
    );
}

export default {
    menu: { label: "Products", to: "/products", order: 10 },
    routes: [{ path: "/products", element: <ProductsPage /> }, { path: "/products/:id", element: <ProductPage /> }],
};
