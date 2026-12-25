import { useCallback, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { centsToText, textToCents } from "../../format.js";
import { useLoad } from "../../hooks/use-load.js";

function varianceText(count) {
    if (count.differenceCents < 0) return `Missing ${centsToText(-count.differenceCents)}`;
    if (count.differenceCents > 0) return `Over by ${centsToText(count.differenceCents)}`;
    return "Exact";
}

const columns = [
    { header: "Date", render: (count) => count.date },
    { header: "Opening cash", render: (count) => centsToText(count.openingCents) },
    { header: "Cash sales", render: (count) => centsToText(count.cashSalesCents) },
    { header: "Counted cash", render: (count) => centsToText(count.countedCents) },
    { header: "Variance", render: varianceText },
];

function CashDrawerPage() {
    const loadCounts = useCallback(() => request("GET", "/cash-counts"), []);
    const { data: counts = [], error, reload } = useLoad(loadCounts, []);
    const [actionError, setActionError] = useState(null);

    async function save(values) {
        await request("PUT", `/cash-counts/${values.date}`, {
            openingCents: textToCents(values.openingCash),
            cashSalesCents: textToCents(values.cashSales),
            countedCents: textToCents(values.countedCash),
        });
        reload();
    }

    async function remove(date) {
        setActionError(null);
        await request("DELETE", `/cash-counts/${date}`);
        reload();
    }

    const countColumns = [...columns, {
        header: "Actions",
        render: (count) => <ActionButton variant="danger" onClick={() => remove(count.date)} onError={setActionError}>Delete count {count.date}</ActionButton>,
    }];

    return <section>
        <h1>Cash drawer</h1>
        <Notice>{error?.message}</Notice>
        <Notice>{actionError?.message}</Notice>
        <Form initialValues={{ date: "", openingCash: "", cashSales: "", countedCash: "" }} submitLabel="Save count" onSubmit={save}>
            <Field label="Count date" name="date" type="date" />
            <Field label="Opening cash" name="openingCash" inputMode="decimal" />
            <Field label="Cash sales" name="cashSales" inputMode="decimal" />
            <Field label="Counted cash" name="countedCash" inputMode="decimal" />
        </Form>
        <DataTable columns={countColumns} rows={counts} emptyText="No counts yet" />
    </section>;
}

export default {
    menu: { label: "Cash drawer", to: "/cash-drawer", order: 130 },
    routes: [{ path: "/cash-drawer", element: <CashDrawerPage /> }],
};

export { CashDrawerPage };
