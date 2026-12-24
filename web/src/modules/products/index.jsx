import { useCallback, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import ChoiceField from "../../components/ChoiceField.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import ProductPicture, { colorNames, pictureNames } from "../../components/ProductPicture.jsx";
import { useLoad } from "../../hooks/use-load.js";
import { centsToText, textToCents } from "../../format.js";

const columns = [
    { header: "Product", render: (product) => <Link to={`/products/${product.id}`}>{product.name}</Link> },
    { header: "SKU", render: (product) => product.sku },
    { header: "Category", render: (product) => product.categoryName || "No category" },
    { header: "Price", render: (product) => centsToText(product.priceCents) },
    { header: "Reorder level", render: (product) => product.reorderLevel },
];

function ProductsPage() {
    const loadProducts = useCallback(async () => {
        const [products, categories] = await Promise.all([request("GET", "/products"), request("GET", "/categories")]);
        return { products, categories };
    }, []);
    const { data, error, reload } = useLoad(loadProducts, []);
    const [searchParams, setSearchParams] = useSearchParams();
    const categories = data?.categories ?? [];
    const products = data?.products ?? [];
    const selected = searchParams.get("category") ?? "all";
    const selectedIsCategory = categories.some((category) => String(category.id) === selected);
    let filtered = products;
    if (selected === "none") filtered = products.filter((product) => product.categoryId == null);
    if (selectedIsCategory) filtered = products.filter((product) => String(product.categoryId) === selected);
    const choices = [
        { value: "all", label: `Everything ${products.length}` },
        ...categories.map((category) => ({ value: String(category.id), label: `${category.name} ${products.filter((product) => product.categoryId === category.id).length}` })),
        ...(products.some((product) => product.categoryId == null) ? [{ value: "none", label: `No category ${products.filter((product) => product.categoryId == null).length}` }] : []),
    ];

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
            {categories.length > 0 ? <div className="filters"><ChoiceField label="Show" name="category" choices={choices} value={selectedIsCategory || selected === "none" || selected === "all" ? selected : "all"} onChange={(value) => setSearchParams(value === "all" ? {} : { category: value }, { replace: true })} /></div> : null}
            <DataTable columns={columns} rows={filtered} emptyText={selected !== "all" && (selected === "none" || selectedIsCategory) ? "Nothing in this category" : "No products yet"} emptyHint={selected !== "all" && (selected === "none" || selectedIsCategory) ? "Open a product to give it this category." : "Add your first product with the form below."} />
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
    const loadProduct = useCallback(async () => {
        const [product, categories] = await Promise.all([request("GET", `/products/${id}`), request("GET", "/categories")]);
        return { ...product, categories };
    }, [id]);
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
            categoryId: values.categoryId === "" ? null : Number(values.categoryId),
            picture: values.picture,
            color: values.color,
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
    const initialValues = { name: data.name, sku: data.sku, price: centsToText(data.priceCents), reorderLevel: String(data.reorderLevel), categoryId: data.categoryId == null ? "" : String(data.categoryId), color: data.color ?? "sand", picture: data.picture ?? "box" };
    return (
        <main>
            <div className="product-title"><ProductPicture picture={initialValues.picture} color={initialValues.color} /><h2>{data.name}</h2></div>
            <Notice>{error?.message}</Notice>
            <Notice>{actionError?.message}</Notice>
            {data.archived ? <p>This product is archived</p> : null}
            <Form key={JSON.stringify(initialValues)} initialValues={initialValues} submitLabel="Save changes" onSubmit={async (values) => { await save(values); setSaved(true); }}>
                {(values) => <>
                <Field label="Product name" name="name" />
                <Field label="SKU" name="sku" />
                <Field label="Price" name="price" inputMode="decimal" />
                <Field label="Reorder level" name="reorderLevel" inputMode="numeric" />
                <ChoiceField label="Category" name="categoryId" choices={[{ value: "", label: "No category" }, ...data.categories.map((category) => ({ value: String(category.id), label: category.name }))]} />
                <ChoiceField label="Color" name="color" choices={colorNames.map((name) => ({ value: name, label: <><span className="color-dot" data-color={name} aria-hidden="true" />{name[0].toUpperCase() + name.slice(1)}</> }))} />
                <ChoiceField label="Picture" name="picture" choices={pictureNames.map((name) => ({ value: name, label: <><ProductPicture picture={name} color={values.color} />{name[0].toUpperCase() + name.slice(1)}</> }))} />
            </>}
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
