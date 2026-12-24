import { centsToText } from "../../format.js";
import { sumUp } from "./receipt-lines.js";

export default function Receipt({ lines, date }) {
    const { itemCount, totalCents } = sumUp(lines);
    return (
        <div className="receipt">
            <h2>This sale</h2>
            <p className="receipt-date">{date}</p>
            {lines.length === 0 ? <p>Tap a product to start.</p> : <ul>{lines.map((line) => (
                <li key={line.id}>
                    <span>{line.name}</span>
                    <strong>{centsToText(line.priceCents * line.quantity)}</strong>
                    <small>{line.quantity} x {centsToText(line.priceCents)}</small>
                </li>
            ))}</ul>}
            <p><span>{itemCount} {itemCount === 1 ? "item" : "items"}</span><span>{centsToText(totalCents)}</span></p>
            <p className="to-pay"><span>To pay</span><strong>{centsToText(totalCents)}</strong></p>
        </div>
    );
}
