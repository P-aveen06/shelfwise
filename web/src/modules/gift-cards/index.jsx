import { useCallback } from "react";
import { Link, useParams } from "react-router";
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
        { header: "Card number", render: (card) => <Link to={`/gift-cards/${card.id}`}>{card.number}</Link> },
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

function GiftCardPage() {
    const { id } = useParams();
    const loadCard = useCallback(() => request("GET", `/gift-cards/${id}`), [id]);
    const loadUses = useCallback(() => request("GET", `/gift-cards/${id}/uses`), [id]);
    const cardState = useLoad(loadCard, [loadCard]);
    const usesState = useLoad(loadUses, [loadUses]);

    async function useCard(values) {
        await request("POST", `/gift-cards/${id}/uses`, {
            amountCents: textToCents(values.amount),
            usedOn: values.usedOn,
        });
        cardState.reload();
        usesState.reload();
    }

    const useColumns = [
        { header: "Date used", render: (use) => use.usedOn },
        { header: "Amount used", render: (use) => centsToText(use.amountCents) },
        { header: "Remaining amount", render: (use) => `${centsToText(use.leftCents)} left` },
    ];

    return (
        <main>
            <Link to="/gift-cards">Gift cards</Link>
            {cardState.error ? <Notice>{cardState.error.message}</Notice> : null}
            {usesState.error ? <Notice>{usesState.error.message}</Notice> : null}
            {cardState.data ? <>
                <h2>{cardState.data.number}</h2>
                <p>{centsToText(cardState.data.leftCents)} left</p>
                <h3>Use history</h3>
                <DataTable columns={useColumns} rows={usesState.data ?? []} emptyText="Not used yet" />
                <Form key={cardState.data.id} initialValues={{ amount: "", usedOn: "" }} submitLabel="Use card" onSubmit={useCard}>
                    <>
                        <Field label="Amount used" name="amount" inputMode="decimal" />
                        <Field label="Date used" name="usedOn" type="date" />
                    </>
                </Form>
            </> : null}
        </main>
    );
}

export default { menu: { label: "Gift cards", to: "/gift-cards", order: 100 }, routes: [{ path: "/gift-cards", element: <GiftCardsPage /> }, { path: "/gift-cards/:id", element: <GiftCardPage /> }] };
