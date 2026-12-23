const configurations = [
    ["", { "/today": "home" }],
    ["Sell", { "/till": "cart", "/sales": "page", "/returns": "back", "/discounts": "tag", "/gift-cards": "gift" }],
    ["Shelves", { "/products": "box", "/categories": "board", "/stock": "layers", "/stock-counts": "list", "/labels": "tag", "/import": "plus" }],
    ["Buy", { "/suppliers": "people", "/purchase-orders": "page", "/reordering": "bell", "/deliveries": "truck" }],
    ["People", { "/customers": "person", "/requests": "message" }],
    ["Money", { "/expenses": "cash", "/cash-drawer": "cash", "/reports": "chart" }],
    ["Shop", { "/checklists": "list", "/find": "search", "/settings": "sliders", "/backup": "disk" }],
];

export const pictures = {
    home: "M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z",
    cart: "M2 3h3l2.6 12h11L21 7H6M7.6 20a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0M16.6 20a1.4 1.4 0 1 0 2.8 0a1.4 1.4 0 1 0 -2.8 0",
    page: "M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h7",
    back: "M9 5L4 10l5 5M4 10h11a5 5 0 0 1 0 10h-3",
    tag: "M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9zM6.8 8a1.2 1.2 0 1 0 2.4 0a1.2 1.2 0 1 0 -2.4 0",
    gift: "M3 9h18v4H3zM5 13h14v8H5zM12 9v12M12 9S10 3 7.5 4.5 9 9 12 9zM12 9s2-6 4.5-4.5S15 9 12 9z",
    box: "M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10",
    board: "M3 4h5v16H3zM10 4h5v11h-5zM17 4h4v7h-4z",
    layers: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
    list: "M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5",
    plus: "M12 5v14M5 12h14",
    people: "M5.5 8a3.5 3.5 0 1 0 7 0a3.5 3.5 0 0 0 -7 0M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.5c2.2.8 3.5 2.8 3.5 5.5",
    bell: "M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 21h4",
    truck: "M2 6h12v11H2zM14 10h4l4 4v3h-8zM4.7 18a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0M15.7 18a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0 -3.6 0",
    person: "M8 8a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7",
    message: "M3 5h18v12H9l-5 4v-4H3z",
    cash: "M2 6h20v12H2zM9.2 12a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0 -5.6 0",
    chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
    search: "M4 11a7 7 0 1 0 14 0a7 7 0 0 0 -14 0M21 21l-5-5",
    sliders: "M4 7h9M17 7h3M4 17h3M11 17h9M13 7a2 2 0 1 0 4 0a2 2 0 0 0 -4 0M7 17a2 2 0 1 0 4 0a2 2 0 0 0 -4 0",
    disk: "M4 4h13l3 3v13H4zM8 4v5h7V4M8 20v-6h8v6",
    dot: "M9 12a3 3 0 1 0 6 0a3 3 0 0 0 -6 0",
};

export const brandPicture = "tag";

export function groupMenu(menu) {
    const byPath = new Map(configurations.flatMap(([title, pages]) => Object.entries(pages).map(([to, picture]) => [to, { title, picture }])));
    const groups = [];
    const grouped = new Map();
    for (const entry of menu) {
        const config = byPath.get(entry.to) ?? { title: "More", picture: "dot" };
        let group = grouped.get(config.title);
        if (!group) {
            group = { title: config.title, entries: [] };
            grouped.set(config.title, group);
            groups.push(group);
        }
        group.entries.push({ ...entry, picture: config.picture });
    }
    return groups;
}
