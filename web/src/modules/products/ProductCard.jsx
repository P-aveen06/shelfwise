import { Link } from "react-router";
import ProductPicture from "../../components/ProductPicture.jsx";
import { centsToText } from "../../format.js";

export default function ProductCard({ product, onHand = 0, low = false }) {
    const denominator = 4 * product.reorderLevel;
    let width = Math.min(100, (onHand / denominator) * 100);
    if (product.reorderLevel === 0) width = onHand > 0 ? 100 : 0;
    return (
        <li className="product-card">
            <ProductPicture picture={product.picture ?? "box"} color={product.color ?? "sand"} />
            <div className="product-facts">
                <Link className="product-name" to={`/products/${product.id}`}>{product.name}</Link>
                <p><span>{product.sku}</span><span className={low ? "low" : undefined}>{low ? `${onHand} left, order now` : `${onHand} left`}</span></p>
                <span className="stock-bar" data-low={String(low)} aria-hidden="true"><span style={{ width: `${width}%` }} /></span>
            </div>
            <p className="price-tag"><strong>{centsToText(product.priceCents)}</strong><span>each</span></p>
        </li>
    );
}
