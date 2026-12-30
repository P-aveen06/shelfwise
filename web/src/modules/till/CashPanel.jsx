import { useState } from "react";
import ActionButton from "../../components/ActionButton.jsx";
import ChoiceField from "../../components/ChoiceField.jsx";
import Field from "../../components/Field.jsx";
import Notice from "../../components/Notice.jsx";
import { centsToText, textToCents } from "../../format.js";

export default function CashPanel({ amountCents, onTakeCash, error }) {
    const [tender, setTender] = useState("exact");
    const [otherAmount, setOtherAmount] = useState("");
    const noteChoices = [10, 20, 50, 100]
        .filter((amount) => amount * 100 > amountCents)
        .map((amount) => ({ value: String(amount), label: String(amount) }));
    const choices = [
        { value: "exact", label: "Exact" },
        ...noteChoices,
        { value: "other", label: "Other" },
    ];
    let givenCents = amountCents;
    if (tender === "other") givenCents = textToCents(otherAmount);
    else if (tender !== "exact") givenCents = Number(tender) * 100;
    const enough = Number.isFinite(givenCents) && givenCents >= amountCents;
    const changeCents = enough ? givenCents - amountCents : 0;

    return (
        <div className="cash">
            <ChoiceField label="Cash given" name="cashGiven" choices={choices} value={tender} onChange={setTender} />
            {tender === "other" ? <Field label="Amount given" name="amountGiven" value={otherAmount} onChange={setOtherAmount} /> : null}
            <p className="change"><span>Change to give</span><strong>{centsToText(changeCents)}</strong></p>
            <Notice>{error || ((tender === "other" && otherAmount !== "" && !enough) ? "That is not enough" : null)}</Notice>
            <ActionButton variant="primary" onClick={() => onTakeCash(givenCents)} onError={() => {}}>
                Take {centsToText(amountCents)} in cash
            </ActionButton>
        </div>
    );
}

export { CashPanel };
