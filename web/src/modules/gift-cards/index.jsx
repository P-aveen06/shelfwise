import { useCallback } from "react";
import { request } from "../../api.js";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { centsToText, textToCents } from "../../format.js";
import { useLoad } from "../../hooks/use-load.js";

function GiftCardsPage() {
    const loadCards = useCallback(() => request("GET", "/gift-cards"), []);
    const { data: cards, error, reload } = useLoad(loadCards, []);

    async function sell(values) {
        await request("POST", "/gift-cards", {
            buyer: values.buyer,
            amountCents: textToCents(values.amount),
            soldOn: values.soldOn,
        });
        reload();
    }

    const columns = [
        { header: "Card number", render: (card) => card.number },
        { header: "Buyer", render: (card) => card.buyer },
        { header: "Remaining amount", render: (card) => `${centsToText(card.leftCents)} left` },
    ];

    return (
        <main>
            <h2>Gift cards</h2>
            <Notice>{error?.message}</Notice>
            <DataTable columns={columns} rows={cards ?? []} emptyText="No gift cards yet" />
            <Form initialValues={{ buyer: "", amount: "", soldOn: "" }} submitLabel="Sell gift card" onSubmit={sell}>
                <>
                    <Field label="Buyer" name="buyer" />
                    <Field label="Amount" name="amount" inputMode="decimal" />
                    <Field label="Sale date" name="soldOn" type="date" />
                </>
            </Form>
        </main>
    );
}

export default { menu: { label: "Gift cards", to: "/gift-cards", order: 100 }, routes: [{ path: "/gift-cards", element: <GiftCardsPage /> }] };
