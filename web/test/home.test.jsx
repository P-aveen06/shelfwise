import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderApp } from "./support.jsx";

describe("home", () => {
    it("shows the shop introduction and keeps the menu guidance", () => {
        renderApp("/", { modules: [] });

        expect(screen.getByRole("heading", { level: 2, name: "Start your shop in three steps" })).toBeInTheDocument();
        const titles = ["Add what you sell", "Count what is on the shelf", "Ring up the first sale"];
        const steps = screen.getByRole("list", { name: "" });
        expect(within(steps).getAllByText(/.+/).map((element) => element.textContent)).toEqual(expect.arrayContaining(titles));
        const strongTitles = within(steps).getAllByText(/.+/).filter((element) => element.tagName === "STRONG");
        expect(strongTitles.map((element) => element.textContent)).toEqual(titles);
        expect(within(steps).getByText("Give every product a name, a code and a price.")).toBeInTheDocument();
        expect(screen.getByText("Stock, suppliers and orders for a small shop.")).toBeInTheDocument();
        expect(screen.getByText("No pages yet")).toBeInTheDocument();
    });
});
