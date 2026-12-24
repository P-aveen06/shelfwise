import { useCallback, useState } from "react";
import { Link } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import ChoiceField from "../../components/ChoiceField.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Notice from "../../components/Notice.jsx";
import ProductPicture from "../../components/ProductPicture.jsx";
import { useLoad } from "../../hooks/use-load.js";
import { centsToText } from "../../format.js";
import { todayText } from "../../today.js";
import Receipt from "./Receipt.jsx";
import { changeQuantity } from "./receipt-lines.js";

const emptyColumns = [];

function TillPage() {
    const loadTill = useCallback(async () => {
        const [products, stock, categories] = await Promise.all([
            request("GET", "/products"), request("GET", "/stock"), request("GET", "/categories"),
        ]);
        return { products, stock, categories };
    }, []);
    const { data, error, reload } = useLoad(loadTill, []);
    const [query, setQuery] = useState("");
    const [category, setCategory] = useState("all");
    const [lines, setLines] = useState([]);
    const [soldOn, setSoldOn] = useState(todayText());
    const [saleError, setSaleError] = useState(null);
    const [savedSale, setSavedSale] = useState(null);
    const products = data?.products ?? [];
    const categories = data?.categories ?? [];
    const stock = data?.stock ?? [];
    const available = products.map((product) => ({
        ...product,
        onHand: stock.find((item) => item.productId === product.id)?.onHand ?? 0,
    }));
    const words = query.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
    const filtered = available.filter((product) =>
        (category === "all" || String(product.categoryId) === category) &&
        words.every((word) => `${product.name} ${product.sku}`.toLocaleLowerCase().includes(word)));

    function addProduct(product) {
        setSavedSale(null);
        setSaleError(null);
        const quantity = lines.find((line) => line.id === product.id)?.quantity ?? 0;
        if (quantity < product.onHand) setLines((current) => changeQuantity(current, product, 1));
    }

    async function finishSale() {
        setSaleError(null);
        setSavedSale(null);
        try {
            const sale = await request("POST", "/sales", {
                soldOn,
                lines: lines.map((line) => ({ productId: line.id, quantity: line.quantity })),
            });
            setLines([]);
            setSavedSale(sale);
            reload();
        } catch (failure) {
            setSaleError(failure);
        }
    }

    return (
        <section>
            <h1>Till</h1>
            <Notice>{error?.message}</Notice>
            <div className="with-side">
                <div>
                    <div className="filters">
                        <Field label="Name or SKU" name="query" value={query} onChange={setQuery} />
                        {categories.length > 0 ? <ChoiceField label="Show" name="category" value={category} onChange={setCategory} choices={[
                            { value: "all", label: "Everything" },
                            ...categories.map((item) => ({ value: String(item.id), label: item.name })),
                        ]} /> : null}
                    </div>
                    {filtered.length === 0 ? <DataTable columns={emptyColumns} rows={[]} emptyText="Nothing to sell here" emptyHint="Add products on the Products page and count them on the Stock page." /> : (
                        <div className="till-products">{filtered.map((product) => {
                            const quantity = lines.find((line) => line.id === product.id)?.quantity ?? 0;
                            const remaining = Math.max(0, product.onHand - quantity);
                            return <button key={product.id} type="button" className="till-product" disabled={remaining === 0} onClick={() => addProduct(product)}>
                                <ProductPicture picture={product.picture} color={product.color} />
                                <span>{product.name}</span>
                                <strong>{centsToText(product.priceCents)}</strong>
                                <small>{remaining === 0 ? "None left" : `${remaining} left`}</small>
                            </button>;
                        })}</div>
                    )}
                </div>
                <div className="till-side">
                    <Receipt lines={lines} date={soldOn} />
                    <Notice>{saleError?.message}</Notice>
                    <Field label="Sale date" name="soldOn" type="date" value={soldOn} onChange={setSoldOn} />
                    <ActionButton variant="primary" onClick={finishSale} onError={setSaleError}>Finish sale</ActionButton>
                    {savedSale ? <p role="status">Sale {savedSale.id} is saved. <Link to={`/sales/${savedSale.id}`}>Open sale {savedSale.id}</Link></p> : null}
                </div>
            </div>
        </section>
    );
}

export default {
    menu: { label: "Till", to: "/till", order: 5 },
    routes: [{ path: "/till", element: <TillPage /> }],
};
