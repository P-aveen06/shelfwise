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
import { useSavedChoice } from "../../hooks/use-saved-choice.js";
import { centsToText, textToCents } from "../../format.js";
import ProductCard from "./ProductCard.jsx";

const emptyColumns = [];

function ProductsPage() {
    const loadProducts = useCallback(async () => {
        const [products, categories, stock] = await Promise.all([request("GET", "/products"), request("GET", "/categories"), request("GET", "/stock")]);
        return { products, categories, stock };
    }, []);
    const { data, error, reload } = useLoad(loadProducts, []);
    const [searchParams, setSearchParams] = useSearchParams();
    const [view, setView] = useSavedChoice("shelfwise.products-view", ["Shelf", "List"]);
    const [query, setQuery] = useState("");
    const categories = data?.categories ?? [];
    const products = data?.products ?? [];
    const stock = data?.stock ?? [];
    const withStock = products.map((product) => ({ ...product, ...(stock.find((item) => item.productId === product.id) ?? { onHand: 0, low: 0 <= product.reorderLevel }) }));
    const lowCount = withStock.filter((product) => product.low).length;
    const selected = searchParams.get("category") ?? "all";
    const selectedIsCategory = categories.some((category) => String(category.id) === selected);
    let filtered = withStock;
    if (selected === "none") filtered = withStock.filter((product) => product.categoryId == null);
    else if (selected === "low") filtered = withStock.filter((product) => product.low);
    else if (selectedIsCategory) filtered = withStock.filter((product) => String(product.categoryId) === selected);
    const words = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
    filtered = filtered.filter((product) => {
        const searchable = `${product.name} ${product.sku}`.toLocaleLowerCase();
        return words.every((word) => searchable.includes(word));
    });
    const choices = [
        { value: "all", label: `Everything ${products.length}` },
        ...categories.map((category) => ({ value: String(category.id), label: `${category.name} ${products.filter((product) => product.categoryId === category.id).length}` })),
        ...(products.some((product) => product.categoryId == null) ? [{ value: "none", label: `No category ${products.filter((product) => product.categoryId == null).length}` }] : []),
        { value: "low", label: `To order ${lowCount}` },
    ];

    let productContent;
    if (filtered.length === 0) {
        productContent = <DataTable columns={emptyColumns} rows={[]} emptyText={products.length === 0 ? "No products yet" : "Nothing here"} emptyHint={products.length === 0 ? "Add your first product with the form on this page." : "Choose Everything or change the words to find."} />;
    } else if (view === "Shelf") {
        productContent = <ul className="shelf">{filtered.map((product) => <ProductCard key={product.id} product={product} onHand={product.onHand} low={product.low} />)}</ul>;
    } else {
        productContent = <DataTable columns={[
            { header: "Product", render: (product) => <Link to={`/products/${product.id}`}>{product.name}</Link> },
            { header: "SKU", render: (product) => product.sku },
            { header: "Category", render: (product) => product.categoryName || "No category" },
            { header: "Price", render: (product) => centsToText(product.priceCents) },
            { header: "Left", render: (product) => product.low ? <span className="low">{product.onHand}, order now</span> : `${product.onHand} left` },
            { header: "Order at", render: (product) => product.reorderLevel },
        ]} rows={filtered} />;
    }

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
            <div className="product-title"><h2>Products</h2></div>
            <Notice>{error?.message}</Notice>
            <p className="lead">{products.length} on the shelves, {lowCount} to order</p>
            <div className="filters">
                <Field label="Find a product" name="search" value={query} onChange={setQuery} />
                <ChoiceField label="View" name="view" choices={[{ value: "Shelf", label: "Shelf" }, { value: "List", label: "List" }]} value={view} onChange={setView} />
                <ChoiceField label="Show" name="category" choices={choices} value={selectedIsCategory || selected === "none" || selected === "low" || selected === "all" ? selected : "all"} onChange={(value) => setSearchParams(value === "all" ? {} : { category: value }, { replace: true })} />
            </div>
            <div className="with-side">
                <section aria-label="Products">
                    {productContent}
                </section>
                <section>
                    <h3>Add a product</h3>
                    <Form initialValues={{ name: "", sku: "", price: "", reorderLevel: "" }} submitLabel="Add product" onSubmit={addProduct}>
                <Field label="Product name" name="name" />
                <Field label="SKU" name="sku" />
                <Field label="Price" name="price" inputMode="decimal" />
                <Field label="Reorder level" name="reorderLevel" inputMode="numeric" />
                    </Form>
                </section>
            </div>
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
