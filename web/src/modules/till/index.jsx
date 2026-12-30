import { useCallback, useRef, useState } from "react";
import { Link } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import ChoiceField from "../../components/ChoiceField.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import ProductPicture from "../../components/ProductPicture.jsx";
import { useLoad } from "../../hooks/use-load.js";
import { centsToText } from "../../format.js";
import { sumUp } from "./receipt-lines.js";
import { todayText } from "../../today.js";
import Receipt from "./Receipt.jsx";
import HeldSales from "./HeldSales.jsx";
import { changeQuantity } from "./receipt-lines.js";
import CashPanel from "./CashPanel.jsx";

const emptyColumns = [];

function TillPage() {
    const loadTill = useCallback(async () => {
        const [products, stock, categories] = await Promise.all([
            request("GET", "/products"), request("GET", "/stock"), request("GET", "/categories"),
        ]);
        return { products, stock, categories };
    }, []);
    const { data, error, reload } = useLoad(loadTill, []);
    const { data: heldSales = [], reload: reloadHeldSales } = useLoad(() => request("GET", "/held-sales"), []);
    const [query, setQuery] = useState("");
    const [category, setCategory] = useState("all");
    const [lines, setLines] = useState([]);
    const [soldOn, setSoldOn] = useState(todayText());
    const [saleError, setSaleError] = useState(null);
    const [holdError, setHoldError] = useState(null);
    const [savedSale, setSavedSale] = useState(null);
    const [discount, setDiscount] = useState(null);
    const [discountError, setDiscountError] = useState(null);
    const discountCheck = useRef(0);
    const { totalCents } = sumUp(lines);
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
        if (quantity < product.onHand) {
            const next = changeQuantity(lines, product, 1);
            setLines(next);
            if (discount) void recheckDiscount(discount.code, sumUp(next).totalCents, soldOn);
        }
    }

    function updateQuantity(line, step) {
        setSavedSale(null);
        setSaleError(null);
        const product = available.find((item) => item.id === line.id);
        if (step > 0 && line.quantity >= (product?.onHand ?? 0)) {
            setDiscountError(new Error("Not enough stock"));
            return;
        }
        setDiscountError(null);
        const next = changeQuantity(lines, product, step);
        setLines(next);
        if (discount) void recheckDiscount(discount.code, sumUp(next).totalCents, soldOn);
    }

    async function checkCode(values) {
        setDiscountError(null);
        const checked = await request("POST", "/discounts/check", { code: values.code, totalCents, date: soldOn });
        setDiscount({ code: values.code, ...checked });
    }

    async function recheckDiscount(code, amount, date) {
        const checkId = discountCheck.current + 1;
        discountCheck.current = checkId;
        try {
            const checked = await request("POST", "/discounts/check", { code, totalCents: amount, date });
            if (discountCheck.current !== checkId) return;
            setDiscount((current) => current?.code === code ? { ...current, ...checked } : current);
            setDiscountError(null);
        } catch (failure) {
            if (discountCheck.current !== checkId) return;
            setDiscount(null);
            setDiscountError(failure);
        }
    }

    async function putOnHold(values) {
        setHoldError(null);
        if (!lines.length) { setHoldError(new Error("Add at least one line")); return; }
        try {
            await request("POST", "/held-sales", {
                name: values.name, heldOn: soldOn,
                lines: lines.map((line) => ({ productId: line.id, quantity: line.quantity })),
            });
            setLines([]);
            setDiscount(null);
            setDiscountError(null);
            reloadHeldSales();
        } catch (failure) {
            setHoldError(failure);
        }
    }

    async function pickUp(sale) {
        setHoldError(null);
        if (lines.length) { setHoldError(new Error("Finish this sale or put it on hold first")); return; }
        try {
            await request("DELETE", `/held-sales/${sale.id}`);
            setLines(sale.lines.map((line) => ({ id: line.productId, name: line.name, priceCents: line.priceCents, quantity: line.quantity })));
            setSoldOn(sale.heldOn);
            setDiscount(null);
            setDiscountError(null);
            reloadHeldSales();
        } catch (failure) {
            setHoldError(failure);
        }
    }

    async function finishSale(givenCents) {
        setSaleError(null);
        setSavedSale(null);
        if (!Number.isFinite(givenCents) || givenCents < (discount?.payCents ?? totalCents)) {
            setSaleError(new Error("That is not enough"));
            return;
        }
        try {
            const sale = await request("POST", "/sales", {
                soldOn,
                lines: lines.map((line) => ({ productId: line.id, quantity: line.quantity })),
                discountCode: discount?.code ?? null,
            });
            setLines([]);
            setDiscount(null);
            setDiscountError(null);
            setSavedSale({ ...sale, changeCents: givenCents - (discount?.payCents ?? totalCents) });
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
                    <HeldSales sales={heldSales} onPickUp={pickUp} onError={setHoldError} />
                </div>
                <div className="till-side">
                    <Receipt lines={lines} date={soldOn} onQuantityChange={updateQuantity} discountCode={discount?.code} discountCents={discount?.discountCents} payCents={discount?.payCents} />
                    <Notice>{discountError?.message}</Notice>
                    <Notice>{holdError?.message}</Notice>
                    {discount ? <ActionButton variant="secondary" onClick={() => { setDiscount(null); setDiscountError(null); }}>Remove code {discount.code}</ActionButton> : <Form initialValues={{ code: "" }} submitLabel="Use code" onSubmit={checkCode}><Field label="Discount code" name="code" /></Form>}
                    <Field label="Sale date" name="soldOn" type="date" value={soldOn} onChange={(value) => { setSoldOn(value); if (discount) void recheckDiscount(discount.code, totalCents, value); }} />
                    <CashPanel key={totalCents} amountCents={discount?.payCents ?? totalCents} onTakeCash={finishSale} error={saleError?.message} />
                    <Form initialValues={{ name: "" }} submitLabel="Put on hold" onSubmit={putOnHold}><Field label="Hold for" name="name" /></Form>
                    {savedSale ? <p role="status">Sale {savedSale.id} is saved. Give back {centsToText(savedSale.changeCents)}. <Link to={`/sales/${savedSale.id}`}>Open sale {savedSale.id}</Link></p> : null}
                </div>
            </div>
        </section>
    );
}

export default {
    menu: { label: "Till", to: "/till", order: 5 },
    routes: [{ path: "/till", element: <TillPage /> }],
};
