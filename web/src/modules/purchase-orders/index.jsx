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

const orderColumns = [
    { header: "Order", render: (order) => <Link to={`/purchase-orders/${order.id}`}>Order {order.id}</Link> },
    { header: "Supplier", render: (order) => order.supplierName },
    { header: "Status", render: (order) => order.status },
    { header: "Total", render: (order) => centsToText(order.totalCents) },
];

function PurchaseOrdersPage() {
    const loadOrders = useCallback(() => request("GET", "/purchase-orders"), []);
    const loadSuppliers = useCallback(() => request("GET", "/suppliers"), []);
    const loadProducts = useCallback(() => request("GET", "/products"), []);
    const { data: orders, error: ordersError, reload } = useLoad(loadOrders, []);
    const { data: suppliers, error: suppliersError } = useLoad(loadSuppliers, []);
    const { data: products, error: productsError } = useLoad(loadProducts, []);
    const [lines, setLines] = useState([]);
    const [lineError, setLineError] = useState(null);
    const [saveError, setSaveError] = useState(null);
    const [supplierName, setSupplierName] = useState("");

    async function addLine(values) {
        setLineError(null);
        const product = (products ?? []).find((item) => item.name.toLowerCase() === values.product.trim().toLowerCase());
        if (!product) throw new Error("No product with that name");
        const quantity = Number(values.quantity);
        if (!Number.isInteger(quantity) || quantity < 1) throw new Error("Quantity must be a whole number of at least 1");
        const costCents = textToCents(values.costPrice);
        if (!Number.isSafeInteger(costCents) || costCents < 0) throw new Error("Cost price must be a valid non-negative amount");
        setLines((current) => [...current, { productId: product.id, name: product.name, quantity, costCents }]);
    }

    async function save() {
        setSaveError(null);
        const supplier = (suppliers ?? []).find((item) => item.name.toLowerCase() === supplierName.trim().toLowerCase());
        if (!supplier) { setSaveError(new Error("No supplier with that name")); return; }
        if (!lines.length) { setSaveError(new Error("Add at least one line")); return; }
        try {
            await request("POST", "/purchase-orders", { supplierId: supplier.id, lines: lines.map(({ productId, quantity, costCents }) => ({ productId, quantity, costCents })) });
            setLines([]);
            setSupplierName("");
            reload();
        } catch (error) {
            setSaveError(error);
        }
    }

    const lineColumns = [
        { header: "Line", render: (line) => `${line.quantity} x ${line.name}` },
        { header: "Cost price", render: (line) => centsToText(line.costCents) },
        { header: "Action", render: (line) => <ActionButton variant="danger" onClick={() => setLines((current) => current.filter((candidate) => candidate !== line))} onError={setLineError}>Remove {line.name}</ActionButton> },
    ];

    return <main>
        <h2>Purchase orders</h2>
        <Notice>{ordersError?.message}</Notice><Notice>{suppliersError?.message}</Notice><Notice>{productsError?.message}</Notice>
        <DataTable columns={orderColumns} rows={orders ?? []} emptyText="No purchase orders yet" emptyHint="Choose a supplier, add lines and save the first draft." />
        <Field label="Supplier" name="supplier" value={supplierName} onChange={setSupplierName} suggestions={suppliers?.length ? suppliers.map((item) => item.name) : undefined} />
        <Form initialValues={{ product: "", quantity: "", costPrice: "" }} submitLabel="Add line" onSubmit={addLine}>
            <><Field label="Product" name="product" suggestions={products?.length ? products.map((item) => item.name) : undefined} /><Field label="Quantity" name="quantity" inputMode="numeric" /><Field label="Cost price" name="costPrice" /><Notice>{lineError?.message}</Notice><DataTable columns={lineColumns} rows={lines} emptyText="No lines added" /></>
        </Form>
        <Notice>{saveError?.message}</Notice>
        <ActionButton variant="primary" onClick={save} onError={setSaveError}>Save draft</ActionButton>
    </main>;
}

function PurchaseOrderDetailPage() {
    const { id } = useParams();
    const loadOrder = useCallback(() => request("GET", `/purchase-orders/${id}`), [id]);
    const { data: order, error, reload } = useLoad(loadOrder, [loadOrder]);
    const [actionError, setActionError] = useState(null);

    async function act(action) {
        setActionError(null);
        try {
            await request("POST", `/purchase-orders/${id}/${action}`);
            await reload();
        } catch (requestError) {
            setActionError(requestError);
        }
    }

    const lineColumns = [
        { header: "Line", render: (line) => `${line.quantity} x ${line.name}` },
        { header: "Cost price", render: (line) => centsToText(line.costCents) },
        { header: "Total", render: (line) => centsToText(line.quantity * line.costCents) },
    ];
    return <main>
        <h2>Order {id}</h2>
        <Notice>{error?.message}</Notice><Notice>{actionError?.message}</Notice>
        {order ? <>
            <p>Supplier: {order.supplierName}</p>
            <DataTable columns={lineColumns} rows={order.lines} emptyText="No lines" />
            <p>Total: {centsToText(order.totalCents)}</p>
            <p>Status: {order.status}</p>
            {order.status === "draft" ? <ActionButton variant="primary" onClick={() => act("send")}>Send order</ActionButton> : null}
            {order.status === "sent" ? <ActionButton variant="primary" onClick={() => act("receive")}>Receive order</ActionButton> : null}
        </> : null}
        <Link to="/purchase-orders">Back to purchase orders</Link>
    </main>;
}

export default { menu: { label: "Purchase orders", to: "/purchase-orders", order: 50 }, routes: [{ path: "/purchase-orders", element: <PurchaseOrdersPage /> }, { path: "/purchase-orders/:id", element: <PurchaseOrderDetailPage /> }] };
