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

const categories = [
    { value: "rent", label: "Rent" },
    { value: "wages", label: "Wages" },
    { value: "supplies", label: "Supplies" },
    { value: "marketing", label: "Marketing" },
    { value: "other", label: "Other" },
];

function ExpensesPage() {
    const loadExpenses = useCallback(() => request("GET", "/expenses"), []);
    const { data: expenses, error, reload } = useLoad(loadExpenses, []);
    const [deleteError, setDeleteError] = useState(null);
    const [monthSummary, setMonthSummary] = useState(null);

    async function addExpense(values) {
        await request("POST", "/expenses", {
            spentOn: values.spentOn,
            amountCents: textToCents(values.amount),
            note: values.note,
            category: values.category,
        });
        reload();
    }

    async function showMonth(values) {
        const summary = await request("GET", `/expenses/months/${values.month}`);
        setMonthSummary(summary);
    }

    async function deleteExpense(expense) {
        setDeleteError(null);
        await request("DELETE", `/expenses/${expense.id}`);
        reload();
    }

    const columns = [
        { header: "Date", render: (expense) => expense.spentOn },
        { header: "Amount", render: (expense) => centsToText(expense.amountCents) },
        { header: "Note", render: (expense) => expense.note ?? "" },
        { header: "Category", render: (expense) => categories.find((category) => category.value === expense.category)?.label ?? expense.category },
        { header: "Action", render: (expense) => <ActionButton variant="danger" onClick={() => deleteExpense(expense)} onError={setDeleteError}>Delete expense {expense.id}</ActionButton> },
    ];

    return (
        <main>
            <h2>Expenses</h2>
            <Notice>{error?.message}</Notice>
            <Notice>{deleteError?.message}</Notice>
            <DataTable columns={columns} rows={expenses ?? []} emptyText="No expenses yet" />
            <Form initialValues={{ month: "" }} submitLabel="Show month" onSubmit={showMonth}>
                <Field label="Month" name="month" />
            </Form>
            {monthSummary ? (
                <section>
                    {monthSummary.categories.length === 0 ? (
                        <p>No expenses in {monthSummary.month}</p>
                    ) : (
                        <>
                            <p>Total for {monthSummary.month}: {centsToText(monthSummary.totalCents)}</p>
                            <p>{monthSummary.categories.map((item) => `${categories.find((category) => category.value === item.category)?.label ?? item.category}: ${centsToText(item.totalCents)}`).join(" ")}</p>
                        </>
                    )}
                </section>
            ) : null}
            <Form initialValues={{ spentOn: "", amount: "", note: "", category: "rent" }} submitLabel="Add expense" onSubmit={addExpense}>
                <>
                    <Field label="Date" name="spentOn" type="date" />
                    <Field label="Amount" name="amount" inputMode="decimal" />
                    <Field label="Note" name="note" />
                    <ChoiceField label="Category" name="category" choices={categories} />
                </>
            </Form>
        </main>
    );
}

export default { menu: { label: "Expenses", to: "/expenses", order: 80 }, routes: [{ path: "/expenses", element: <ExpensesPage /> }] };
