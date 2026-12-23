import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import DataTable from "../src/components/DataTable.jsx";
import suppliers from "../src/modules/suppliers/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const columns = [{ header: "Name", render: (row) => row.name }];
const shelfPath = "M4 12h40M4 26h40M8 4v36M40 4v36M14 26v-7h8v7M27 12V7h7v5";

describe("helpful empty lists", () => {
    it("renders the structured empty state with its optional hint", () => {
        const { container } = render(<DataTable columns={columns} rows={[]} emptyText="No products yet" emptyHint="Add a product." />);
        const empty = container.querySelector(".empty");
        const children = [...empty.children];

        expect(children[0].tagName).toBe("svg");
        expect(children[1].tagName).toBe("P");
        expect(children[2].tagName).toBe("P");
        expect(children[0]).toHaveAttribute("viewBox", "0 0 48 48");
        expect(children[0]).toHaveAttribute("aria-hidden", "true");
        expect(within(children[1]).getByText("No products yet", { selector: "strong" })).toBeInTheDocument();
        expect(children[2]).toHaveTextContent("Add a product.");
        expect(children[0].querySelectorAll("path")).toHaveLength(1);
        expect(children[0].querySelector("path")).toHaveAttribute("d", shelfPath);
    });

    it("renders the empty text without a hint when none is provided", () => {
        const { container } = render(<DataTable columns={columns} rows={[]} emptyText="No products yet" />);

        expect(screen.getByText("No products yet", { selector: "strong" })).toBeInTheDocument();
        expect(container.querySelector(".empty").querySelectorAll("p")).toHaveLength(1);
    });

    it("keeps the suppliers empty list free of a hint", async () => {
        const { request } = await import("../src/api.js");
        request.mockResolvedValueOnce([]);
        renderApp("/suppliers", { modules: [suppliers] });

        expect(await screen.findByText("No suppliers yet", { selector: "strong" })).toBeInTheDocument();
        expect(document.querySelector(".empty").querySelectorAll("p")).toHaveLength(1);
    });
});
