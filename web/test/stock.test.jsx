import { cleanup, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import products from "../src/modules/products/index.jsx";
import stock from "../src/modules/stock/index.jsx";
import suppliers from "../src/modules/suppliers/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const copper = { productId: 1, name: "Copper kettle", sku: "CKT-902", onHand: 0, reorderLevel: 3 };
function enter(label, value) { fireEvent.change(screen.getByLabelText(label), { target: { value } }); }
function setupForm() {
    enter("Product", "Copper kettle");
    enter("Quantity", "2");
    enter("Movement note", "Delivery");
}

describe("Stock module", () => {
    it("registers order 20 and navigation after Products, before Suppliers", () => {
        expect(stock.menu).toEqual({ label: "Stock", to: "/stock", order: 20 });
        expect(stock.routes[0].path).toBe("/stock");
        request.mockResolvedValue([]);
        renderApp("/", { modules: [suppliers, stock, products] });
        const links = screen.getAllByRole("navigation")[0].querySelectorAll("a");
        expect([...links].map((link) => link.textContent)).toEqual(["Products", "Stock", "Suppliers"]);
        fireEvent.click(screen.getByRole("link", { name: "Stock" }));
        expect(screen.getByRole("heading", { name: "Stock" })).toBeInTheDocument();
    });

    it("shows empty stock and form without suggestions", async () => {
        request.mockResolvedValueOnce([]);
        renderApp("/stock", { modules: [stock] });
        expect(await screen.findByText("No products to count")).toBeInTheDocument();
        for (const label of ["Product", "Quantity", "Movement note"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Stock in" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Stock out" })).toBeInTheDocument();
        expect(screen.getByLabelText("Product")).not.toHaveAttribute("list");
    });

    it("shows product counts and suggestions", async () => {
        request.mockResolvedValueOnce([copper]);
        renderApp("/stock", { modules: [stock] });
        expect(await screen.findByText("Copper kettle")).toBeInTheDocument();
        expect(screen.getByText("0 on hand")).toBeInTheDocument();
        const list = document.getElementById(screen.getByLabelText("Product").getAttribute("list"));
        expect([...list.options].map((option) => option.value)).toEqual(["Copper kettle"]);
    });

    it("posts stock in and refreshes the count", async () => {
        request.mockResolvedValueOnce([copper]).mockResolvedValueOnce({}).mockResolvedValueOnce([{ ...copper, onHand: 2 }]);
        renderApp("/stock", { modules: [stock] });
        await screen.findByText("0 on hand");
        setupForm();
        fireEvent.click(screen.getByRole("button", { name: "Stock in" }));
        expect(await screen.findByText("2 on hand")).toBeInTheDocument();
        expect(request).toHaveBeenNthCalledWith(2, "POST", "/products/1/movements", { type: "in", quantity: 2, note: "Delivery" });
    });

    it("shows low stock at and below the reorder level but not above it", async () => {
        request.mockResolvedValueOnce([
            { ...copper, onHand: 3 },
            { ...copper, productId: 2, name: "Below", onHand: 2 },
            { ...copper, productId: 3, name: "Above", onHand: 4 },
        ]);
        renderApp("/stock", { modules: [stock] });
        expect(await screen.findByText("Copper kettle")).toBeInTheDocument();
        expect(screen.getAllByText("Running low")).toHaveLength(2);
        expect(screen.getByRole("row", { name: /Copper kettle/ })).toHaveTextContent("Running low");
        expect(screen.getByRole("row", { name: /Below/ })).toHaveTextContent("Running low");
        expect(screen.getByRole("row", { name: /Above/ })).not.toHaveTextContent("Running low");
        expect(screen.getByRole("link", { name: "Copper kettle" })).toHaveAttribute("href", "/stock/1");
        expect(screen.getByRole("link", { name: "Below" })).toHaveAttribute("href", "/stock/2");
        expect(screen.getByRole("link", { name: "Above" })).toHaveAttribute("href", "/stock/3");
    });

    it("loads empty and newest-first product history with note fallback", async () => {
        request.mockResolvedValueOnce({ name: "Copper kettle" }).mockResolvedValueOnce([]);
        renderApp("/stock/1", { modules: [stock] });
        expect(await screen.findByRole("heading", { name: "Copper kettle" })).toBeInTheDocument();
        expect(screen.getByText("No movements yet")).toBeInTheDocument();

        cleanup();
        request.mockReset().mockResolvedValueOnce({ name: "Copper kettle" }).mockResolvedValueOnce([
            { id: 1, type: "in", quantity: 3, note: "", balance: 3 },
            { id: 2, type: "out", quantity: 1, note: "Adjustment", balance: 2 },
        ]);
        renderApp("/stock/1", { modules: [stock] });
        expect(await screen.findByRole("heading", { name: "Copper kettle" })).toBeInTheDocument();
        expect(await screen.findByText("Adjustment")).toBeInTheDocument();
        const rows = screen.getAllByRole("row");
        expect(rows[1].cells).toHaveLength(4);
        expect(rows[1].cells[0]).toHaveTextContent("out");
        expect(rows[1].cells[1]).toHaveTextContent("1");
        expect(rows[1].cells[2]).toHaveTextContent("Adjustment");
        expect(rows[1].cells[3]).toHaveTextContent("Balance 2");
        expect(rows[2].cells).toHaveLength(4);
        expect(rows[2].cells[0]).toHaveTextContent("in");
        expect(rows[2].cells[1]).toHaveTextContent("3");
        expect(rows[2].cells[2]).toHaveTextContent("No note");
        expect(rows[2].cells[3]).toHaveTextContent("Balance 3");
    });

    it("shows history request failures", async () => {
        request.mockRejectedValueOnce(new Error("Product unavailable"));
        renderApp("/stock/1", { modules: [stock] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Product unavailable");

        cleanup();
        request.mockReset().mockResolvedValueOnce({ name: "Copper kettle" }).mockRejectedValueOnce(new Error("History unavailable"));
        renderApp("/stock/1", { modules: [stock] });
        expect(await screen.findByRole("alert")).toHaveTextContent("History unavailable");
    });

    it("posts stock out", async () => {
        const stocked = { ...copper, onHand: 5 };
        request.mockResolvedValueOnce([stocked]).mockResolvedValueOnce({}).mockResolvedValueOnce([{ ...stocked, onHand: 3 }]);
        renderApp("/stock", { modules: [stock] });
        await screen.findByText("5 on hand");
        setupForm();
        fireEvent.click(screen.getByRole("button", { name: "Stock out" }));
        expect(await screen.findByText("3 on hand")).toBeInTheDocument();
        expect(request).toHaveBeenNthCalledWith(2, "POST", "/products/1/movements", { type: "out", quantity: 2, note: "Delivery" });
    });

    it("shows movement errors and keeps values after rejected requests", async () => {
        const stocked = { ...copper, onHand: 1 };
        request.mockResolvedValueOnce([stocked]).mockRejectedValueOnce(new Error("Not enough stock"));
        renderApp("/stock", { modules: [stock] });
        await screen.findByText("1 on hand");
        enter("Product", "Copper kettle"); enter("Quantity", "2"); enter("Movement note", "Count adjustment");
        fireEvent.click(screen.getByRole("button", { name: "Stock out" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Not enough stock");
        expect(screen.getByText("1 on hand")).toBeInTheDocument();
        expect(screen.getByLabelText("Product")).toHaveValue("Copper kettle");
        expect(screen.getByLabelText("Quantity")).toHaveValue("2");
        expect(screen.getByLabelText("Movement note")).toHaveValue("Count adjustment");
    });

    it("reports unmatched product names and rejected stock loads", async () => {
        request.mockResolvedValueOnce([copper]);
        renderApp("/stock", { modules: [stock] });
        await screen.findByText("Copper kettle");
        enter("Product", "Mystery item"); enter("Quantity", "1");
        fireEvent.click(screen.getByRole("button", { name: "Stock in" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("No product with that name");

        cleanup();
        request.mockReset().mockRejectedValueOnce(new Error("Could not load stock"));
        renderApp("/stock", { modules: [stock] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not load stock");
    });

    it("shows rejected stock-in API errors and retains entered values", async () => {
        request.mockResolvedValueOnce([copper]).mockRejectedValueOnce(new Error("Movement failed"));
        renderApp("/stock", { modules: [stock] });
        await screen.findByText("Copper kettle");
        setupForm();
        fireEvent.click(screen.getByRole("button", { name: "Stock in" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Movement failed");
        expect(screen.getByLabelText("Product")).toHaveValue("Copper kettle");
        expect(screen.getByLabelText("Quantity")).toHaveValue("2");
        expect(screen.getByLabelText("Movement note")).toHaveValue("Delivery");
    });
});
