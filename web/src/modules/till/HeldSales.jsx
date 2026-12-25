import ActionButton from "../../components/ActionButton.jsx";
import { centsToText } from "../../format.js";

export default function HeldSales({ sales, onPickUp, onError }) {
    return <ul className="held-sales">{sales.map((sale) => (
        <li key={sale.id}>
            <div><strong>On hold: {sale.name}</strong><p>{sale.itemCount} items, {centsToText(sale.totalCents)}</p></div>
            <ActionButton onClick={() => onPickUp(sale)} onError={onError}>Pick up {sale.name}</ActionButton>
        </li>
    ))}</ul>;
}
