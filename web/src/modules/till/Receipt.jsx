import { centsToText } from "../../format.js";
import { sumUp } from "./receipt-lines.js";

export default function Receipt({ lines, date, onQuantityChange, discountCode, discountCents = 0, payCents }) {
    const { itemCount, totalCents } = sumUp(lines);
    return (
        <div className="receipt">
            <h2>This sale</h2>
            <p className="receipt-date">{date}</p>
            {lines.length === 0 ? <p>Tap a product to start.</p> : <ul>{lines.map((line) => (
                <li key={line.id}>
                    <span>{line.name}</span>
                    <strong>{centsToText(line.priceCents * line.quantity)}</strong>
                    <div className="receipt-steps">
                        <button type="button" className="button secondary" onClick={() => onQuantityChange(line, -1)}><span aria-hidden="true">-</span><span className="visually-hidden">One less {line.name}</span></button>
                        <small>{line.quantity} x {centsToText(line.priceCents)}</small>
                        <button type="button" className="button secondary" onClick={() => onQuantityChange(line, 1)}><span aria-hidden="true">+</span><span className="visually-hidden">One more {line.name}</span></button>
                    </div>
                </li>
            ))}</ul>}
            <p><span>{itemCount} {itemCount === 1 ? "item" : "items"}</span><span>{centsToText(totalCents)}</span></p>
            {discountCode ? <p className="receipt-code"><span>Code {discountCode}</span><span>-{centsToText(discountCents)}</span></p> : null}
            <p className="to-pay"><span>To pay</span><strong>{centsToText(payCents ?? totalCents)}</strong></p>
        </div>
    );
}
