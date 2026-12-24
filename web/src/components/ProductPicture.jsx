const pictures = {
    box: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
    bag: "M7 7c-2 3-3 6-3 9a4 4 0 0 0 4 5h8a4 4 0 0 0 4-5c0-3-1-6-3-9zM8 3h8l-1.5 4h-5z",
    bottle: "M10 2h4v5l2 3v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10l2-3zM8 14h8",
    cup: "M4 8h13v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h2a2.5 2.5 0 0 1 0 5h-2M8 2v3M12 2v3",
    apple: "M12 7c-2-2-7-1.5-7 4.5C5 16 8 21 10 21c1 0 1.3-.5 2-.5s1 .5 2 .5c2 0 5-5 5-9.5C19 5.5 14 5 12 7zM12 7c0-2 1-4 3-4",
    soap: "M7 11h10a4 4 0 0 1 4 4v1a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-1a4 4 0 0 1 4-4zM7 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M14 4a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0",
    notebook: "M6 3h13v18H6zM9 3v18M12 8h4M12 12h4M3.5 7H6M3.5 12H6M3.5 17H6",
    pen: "M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4",
    gift: "M3 9h18v4H3zM5 13h14v8H5zM12 9v12M12 9S10 3 7.5 4.5 9 9 12 9zM12 9s2-6 4.5-4.5S15 9 12 9z",
    shirt: "M8 3L3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z",
    plant: "M7 14h10l-1.5 7h-7zM12 14V8M12 8c0-3 2-5 5-5 0 3-2 5-5 5zM12 11c0-2.5-2-4-5-4 0 2.5 2 4 5 4z",
    candle: "M8 10h8v11H8zM12 10V7M12 1.5c1.5 1.8 2 2.6 2 3.5a2 2 0 0 1-4 0c0-.9.5-1.7 2-3.5z",
};

export const pictureNames = ["box", "bag", "bottle", "cup", "apple", "soap", "notebook", "pen", "gift", "shirt", "plant", "candle"];
export const colorNames = ["sand", "green", "orange", "blue", "violet", "teal", "pink", "gray"];

export default function ProductPicture({ picture, color }) {
    return <span className="product-picture" data-color={color} aria-hidden="true"><svg viewBox="0 0 24 24"><path d={pictures[picture]} /></svg></span>;
}
