export function changeQuantity(lines, product, step) {
    const line = lines.find((item) => item.id === product.id);
    if (!line) return step > 0 ? [...lines, { ...product, quantity: step }] : lines;
    const quantity = line.quantity + step;
    if (quantity <= 0) return lines.filter((item) => item.id !== product.id);
    return lines.map((item) => item.id === product.id ? { ...item, quantity } : item);
}

export function sumUp(lines) {
    return lines.reduce((sum, line) => ({
        itemCount: sum.itemCount + line.quantity,
        totalCents: sum.totalCents + line.priceCents * line.quantity,
    }), { itemCount: 0, totalCents: 0 });
}
