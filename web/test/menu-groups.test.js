import { render, screen, within } from "@testing-library/react";
import { createElement } from "react";
import { MemoryRouter } from "react-router";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import SideMenu from "../src/components/SideMenu.jsx";
import { brandPicture, groupMenu, pictures } from "../src/menu-groups.js";

const listed = { label: "Products", to: "/products" };

describe("groupMenu", () => {
    it("returns no groups for an empty menu", () => {
        expect(groupMenu([])).toEqual([]);
    });

    it("keeps entries in order and places More where its first entry occurs", () => {
        const groups = groupMenu([
            { label: "Outside one", to: "/outside-one" },
            listed,
            { label: "Outside two", to: "/outside-two" },
        ]);
        expect(groups.map(({ title }) => title)).toEqual(["More", "Shelves"]);
        expect(groups[0].entries).toEqual([
            { label: "Outside one", to: "/outside-one", picture: "dot" },
            { label: "Outside two", to: "/outside-two", picture: "dot" },
        ]);
        expect(groups[1].entries).toEqual([{ ...listed, picture: "box" }]);
    });

    it("includes only configured pages that are present in the menu", () => {
        expect(groupMenu([listed])).toEqual([{ title: "Shelves", entries: [{ ...listed, picture: "box" }] }]);
    });

    it("keeps sorted Products, Stock, and Suppliers entries in their menu order", () => {
        const groups = groupMenu([
            { label: "Products", to: "/products" },
            { label: "Stock", to: "/stock" },
            { label: "Suppliers", to: "/suppliers" },
        ]);
        expect(groups.map(({ title }) => title)).toEqual(["Shelves", "Buy"]);
        expect(groups.map(({ entries }) => entries.map(({ label }) => label))).toEqual([
            ["Products", "Stock"],
            ["Suppliers"],
        ]);
    });
});

describe("SideMenu pictures and markup", () => {
    it("provides all configured page picture paths and the tag brand picture", () => {
        expect(brandPicture).toBe("tag");
        expect(pictures).toEqual({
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
        });
    });

    it("renders groups, original link names and one-path pictures; empty menus leave Main empty", () => {
        const navigation = render(createElement(MemoryRouter, null, createElement(SideMenu, { menu: [{ label: "Today", to: "/today" }, listed, { label: "Mystery", to: "/mystery" }] })));
        const nav = screen.getByRole("navigation", { name: "Main" });
        expect(screen.getByRole("link", { name: "Shelfwise" })).toHaveAttribute("href", "/");
        expect(within(nav).getByText("Shelves").tagName).toBe("P");
        expect(within(nav).getByText("More").tagName).toBe("P");
        expect(nav.querySelector("h1, h2, h3, a.menu-title")).toBeNull();
        for (const label of ["Today", "Products", "Mystery"]) {
            const link = within(nav).getByRole("link", { name: label });
            expect(link.querySelector("svg.menu-picture")).toHaveAttribute("aria-hidden", "true");
            expect(link.querySelectorAll("svg path")).toHaveLength(1);
        }
        expect(within(nav).queryByRole("link", { name: "Suppliers" })).not.toBeInTheDocument();
        navigation.unmount();
        render(createElement(MemoryRouter, null, createElement(SideMenu, { menu: [] })));
        expect(screen.getByRole("navigation", { name: "Main" })).toBeEmptyDOMElement();
    });

    it("contains the requested navigation styles and large-screen layout", () => {
        const css = readFileSync("src/styles.css", "utf8");
        for (const rule of [
            ".brand { display: flex; align-items: center; gap: 0.625rem;",
            ".site-header nav a { display: flex; flex: none; align-items: center; gap: 0.625rem;",
            ".menu-group { display: flex; flex: none; gap: 0.125rem }",
            ".menu-title { display: none; margin: 0;",
            ".menu-picture { flex: none; width: 1.125rem; height: 1.125rem; fill: none; stroke: currentColor;",
            ".site-header nav, .menu-group { flex-direction: column }",
            ".menu-title { display: block }",
        ]) expect(css).toContain(rule);
    });
});
