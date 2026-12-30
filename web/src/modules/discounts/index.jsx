import { useCallback, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import ChoiceField from "../../components/ChoiceField.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { centsToText, textToCents } from "../../format.js";
import { useLoad } from "../../hooks/use-load.js";

function DiscountsPage() {
    const loadDiscounts = useCallback(() => request("GET", "/discounts"), []);
    const { data: discounts, error, reload } = useLoad(loadDiscounts, []);
    const [deleteError, setDeleteError] = useState(null);
    const [checkResult, setCheckResult] = useState(null);

    async function checkDiscount(values) {
        setCheckResult(null);
        const result = await request("POST", "/discounts/check", {
            code: values.code,
            totalCents: textToCents(values.total),
            date: values.date,
        });
        setCheckResult(result);
    }

    async function addCode(values) {
        const discount = {
            code: values.code,
            kind: values.kind,
            value: values.kind === "amount" ? textToCents(values.value) : Number(values.value),
        };
        if (values.startsOn) discount.startsOn = values.startsOn;
        if (values.endsOn) discount.endsOn = values.endsOn;
        await request("POST", "/discounts", discount);
        reload();
    }

    async function deleteCode(discount) {
        setDeleteError(null);
        await request("DELETE", `/discounts/${discount.id}`);
        reload();
    }

    const columns = [
        { header: "Code", render: (discount) => discount.code },
        { header: "Value", render: (discount) => discount.kind === "percent" ? `${discount.value}% off` : `${centsToText(discount.value)} off` },
        { header: "First day", render: (discount) => discount.startsOn ?? "" },
        { header: "Last day", render: (discount) => discount.endsOn ?? "" },
        { header: "Action", render: (discount) => <ActionButton variant="danger" onClick={() => deleteCode(discount)} onError={setDeleteError}>Delete {discount.code}</ActionButton> },
    ];

    return (
        <main>
            <h2>Discounts</h2>
            <Notice>{error?.message}</Notice>
            <Notice>{deleteError?.message}</Notice>
            <DataTable columns={columns} rows={discounts ?? []} emptyText="No discount codes yet" />
            <h3>New code</h3>
            <Form initialValues={{ code: "", kind: "percent", value: "", startsOn: "", endsOn: "" }} submitLabel="Add discount" onSubmit={addCode}>
                <>
                    <Field label="New code" name="code" />
                    <Field label="Value" name="value" inputMode="decimal" />
                    <ChoiceField label="Discount type" name="kind" choices={[{ value: "percent", label: "Percent off" }, { value: "amount", label: "Amount off" }]} />
                    <Field label="First day" name="startsOn" type="date" />
                    <Field label="Last day" name="endsOn" type="date" />
                </>
            </Form>
            <h3>Try a code</h3>
            <Form initialValues={{ code: "", total: "", date: "" }} submitLabel="Work out price" onSubmit={checkDiscount}>
                <>
                    <Field label="Code to try" name="code" />
                    <Field label="Purchase total" name="total" inputMode="decimal" />
                    <Field label="Purchase date" name="date" type="date" />
                </>
            </Form>
            {checkResult ? (
                <section aria-label="Discount calculation">
                    <p>Discount: {centsToText(checkResult.discountCents)}</p>
                    <p>Customer pays: {centsToText(checkResult.payCents)}</p>
                </section>
            ) : null}
        </main>
    );
}

export default { menu: { label: "Discounts", to: "/discounts", order: 70 }, routes: [{ path: "/discounts", element: <DiscountsPage /> }] };
