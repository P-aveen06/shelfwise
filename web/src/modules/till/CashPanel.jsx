import { useState } from "react";
import ActionButton from "../../components/ActionButton.jsx";
import ChoiceField from "../../components/ChoiceField.jsx";
import Field from "../../components/Field.jsx";
import Notice from "../../components/Notice.jsx";
import { centsToText, textToCents } from "../../format.js";

export default function CashPanel({ amountCents, onPay, onError }) {
    const [choice, setChoice] = useState("exact");
    const [other, setOther] = useState("");
    const [error, setError] = useState(null);
    let givenCents = Number(choice);
    if (choice === "exact") givenCents = amountCents;
    if (choice === "other") givenCents = textToCents(other);
    const valid = Number.isFinite(givenCents) && givenCents >= amountCents;
    const change = valid ? givenCents - amountCents : 0;
    const choices = [
        { value: "exact", label: "Exact" },
        ...[1000, 2000, 5000, 10000].filter((cash) => cash > amountCents).map((cash) => ({ value: String(cash), label: String(cash / 100) })),
        { value: "other", label: "Other" },
    ];

    async function pay() {
        if (!valid) { setError("That is not enough"); return; }
        setError(null);
        const succeeded = await onPay(change);
        if (succeeded === false) return;
        setChoice("exact");
        setOther("");
    }

    return <div className="cash">
        <ChoiceField label="Cash given" name="cashGiven" choices={choices} value={choice} onChange={(value) => { setChoice(value); setError(null); }} />
        {choice === "other" ? <Field label="Amount given" name="amountGiven" value={other} onChange={(value) => { setOther(value); setError(null); }} /> : null}
        <p className="change"><span>Change to give</span><strong>{centsToText(change)}</strong></p>
        <Notice>{error?.message ?? error}</Notice>
        <ActionButton variant="primary" onClick={pay} onError={onError}>Take {centsToText(amountCents)} in cash</ActionButton>
    </div>;
}
