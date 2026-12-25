import { cleanup, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import products from "../src/modules/products/index.jsx";
import sales from "../src/modules/sales/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
const planter = { id: 1, name: "Violet planter", sku: "SALE-VP-401", priceCents: 1000 };
const sale = { id: 1, soldOn: "2026-12-23", itemCount: 2, totalCents: 2000 };
const enter = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

async function loaded(productsList = [planter], salesList = []) {
    request.mockResolvedValueOnce(salesList).mockResolvedValueOnce(productsList);
    renderApp("/sales", { modules: [sales] });
    await screen.findByRole("heading", { name: "Sales" });
}
function addLine(product = "Violet planter", quantity = "2") {
    enter("Product", product); enter("Quantity", quantity);
    fireEvent.click(screen.getByRole("button", { name: "Add line" }));
}

describe("Sales module", () => {
    it("exports order 40 and navigates to the Sales page", async () => {
        expect(sales.menu).toEqual({ label: "Sales", to: "/sales", order: 40 });
        expect(sales.routes[0].path).toBe("/sales");
        request.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
        renderApp("/", { modules: [sales, products] });
        fireEvent.click(screen.getByRole("link", { name: "Sales" }));
        expect(await screen.findByRole("heading", { name: "Sales" })).toBeInTheDocument();
        expect(screen.getByText("No sales yet")).toBeInTheDocument();
    });

    it("renders the form and suggestions with no products and with existing products", async () => {
        await loaded([]);
        expect(screen.getByText("No sales yet")).toBeInTheDocument();
        for (const label of ["Sale date", "Product", "Quantity"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Save sale" })).toBeInTheDocument();
        expect(screen.getByLabelText("Product")).not.toHaveAttribute("list");
        cleanup();
        await loaded([planter]);
        const list = document.getElementById(screen.getByLabelText("Product").getAttribute("list"));
        expect([...list.options].map((option) => option.value)).toEqual(["Violet planter"]);
    });

    it("adds and removes lines and clears product and quantity", async () => {
        await loaded();
        addLine();
        expect(await screen.findByText("2 x Violet planter")).toBeInTheDocument();
        expect(screen.getByLabelText("Product")).toHaveValue("");
        expect(screen.getByLabelText("Quantity")).toHaveValue("");
        fireEvent.click(screen.getByRole("button", { name: "Remove Violet planter" }));
        expect(screen.queryByText("2 x Violet planter")).not.toBeInTheDocument();
    });

    it("validates line requirements and retains lines when date is missing", async () => {
        request.mockResolvedValueOnce([]).mockResolvedValueOnce([planter]).mockRejectedValueOnce(new Error("soldOn is required"));
        renderApp("/sales", { modules: [sales] });
        await screen.findByText("No sales yet");
        fireEvent.click(screen.getByRole("button", { name: "Save sale" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Add at least one line");
        addLine();
        fireEvent.click(screen.getByRole("button", { name: "Save sale" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("soldOn is required");
        expect(screen.getByText("2 x Violet planter")).toBeInTheDocument();
        expect(screen.getByLabelText("Sale date")).toHaveValue("");
    });

    it("saves a dated sale, renders total and refreshes the list", async () => {
        request.mockResolvedValueOnce([]).mockResolvedValueOnce([planter]).mockResolvedValueOnce({ id: 3 }).mockResolvedValueOnce([sale]);
        renderApp("/sales", { modules: [sales] });
        await screen.findByText("No sales yet");
        enter("Sale date", "2026-12-23"); addLine();
        fireEvent.click(screen.getByRole("button", { name: "Save sale" }));
        expect(await screen.findByText("20.00")).toBeInTheDocument();
        expect(screen.getByText("2026-12-23")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/sales", { soldOn: "2026-12-23", lines: [{ productId: 1, quantity: 2 }] });
        expect(screen.queryByText("2 x Violet planter")).not.toBeInTheDocument();
    });

    it("retains date and line on insufficient stock and other rejected saves", async () => {
        request.mockResolvedValueOnce([]).mockResolvedValueOnce([planter]).mockRejectedValueOnce(new Error("Not enough stock"));
        renderApp("/sales", { modules: [sales] });
        await screen.findByText("No sales yet");
        enter("Sale date", "2026-12-23"); addLine();
        fireEvent.click(screen.getByRole("button", { name: "Save sale" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Not enough stock");
        expect(screen.getByLabelText("Sale date")).toHaveValue("2026-12-23");
        expect(screen.getByText("2 x Violet planter")).toBeInTheDocument();

        cleanup();
        request.mockReset().mockResolvedValueOnce([]).mockResolvedValueOnce([planter]).mockRejectedValueOnce(new Error("Save unavailable"));
        renderApp("/sales", { modules: [sales] });
        await screen.findByText("No sales yet");
        enter("Sale date", "2026-12-24"); addLine("Violet planter", "1");
        fireEvent.click(screen.getByRole("button", { name: "Save sale" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Save unavailable");
        expect(screen.getByLabelText("Sale date")).toHaveValue("2026-12-24");
        expect(screen.getByText("1 x Violet planter")).toBeInTheDocument();
    });

    it("handles rejected sales and product-list loads", async () => {
        request.mockRejectedValueOnce(new Error("Sales unavailable")).mockRejectedValueOnce(new Error("Products unavailable"));
        renderApp("/sales", { modules: [sales] });
        expect(await screen.findByText("Sales unavailable")).toBeInTheDocument();
        expect(await screen.findByText("Products unavailable")).toBeInTheDocument();
    });

    it("shows existing populated sales and formats the stored sale-time total", async () => {
        await loaded([], [sale]);
        expect(screen.getByText("2026-12-23")).toBeInTheDocument();
        expect(screen.getByText("20.00")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Sale 1" })).toHaveAttribute("href", "/sales/1");
    });

    it("requests date-filtered totals and shows singular and plural counts", async () => {
        await loaded();
        request.mockResolvedValueOnce({ saleCount: 1, totalCents: 2500 }).mockResolvedValueOnce({ saleCount: 2, totalCents: 5000 });
        enter("From", "2026-03-02"); enter("To", "2026-03-02");
        fireEvent.click(screen.getByRole("button", { name: "Show totals" }));
        expect(await screen.findByText(/1 sale/)).toBeInTheDocument();
        expect(screen.getByText(/Takings: 25\.00/)).toBeInTheDocument();
        expect(request).toHaveBeenLastCalledWith("GET", "/sales/summary?from=2026-03-02&to=2026-03-02");
        enter("From", "2026-03-01"); enter("To", "2026-03-02");
        fireEvent.click(screen.getByRole("button", { name: "Show totals" }));
        expect(await screen.findByText(/2 sales/)).toBeInTheDocument();
        expect(screen.getByText(/Takings: 50\.00/)).toBeInTheDocument();
    });

    it("shows summary API errors and retains entered dates", async () => {
        await loaded();
        request.mockRejectedValueOnce(new Error("from is required"));
        enter("From", "2026-03-01"); enter("To", "2026-03-02");
        fireEvent.click(screen.getByRole("button", { name: "Show totals" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("from is required");
        expect(screen.getByLabelText("From")).toHaveValue("2026-03-01");
        expect(screen.getByLabelText("To")).toHaveValue("2026-03-02");
    });

    it("shows discount details before the total, and omits them when absent", async () => {
        request.mockResolvedValueOnce({ id: 4, soldOn: "2026-03-04", totalCents: 2250, discountCode: "SPRING", discountCents: 250, lines: [] });
        renderApp("/sales/4", { modules: [sales] });
        expect(await screen.findByText("Code SPRING: -2.50")).toBeInTheDocument();
        expect(screen.getByText("Total: 22.50")).toBeInTheDocument();
        expect(screen.getByText("Code SPRING: -2.50").compareDocumentPosition(screen.getByText("Total: 22.50")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

        cleanup();
        request.mockReset().mockResolvedValueOnce({ id: 5, soldOn: "2026-03-05", totalCents: 1000, lines: [] });
        renderApp("/sales/5", { modules: [sales] });
        expect(await screen.findByText("Total: 10.00")).toBeInTheDocument();
        expect(screen.queryByText(/^Code /)).not.toBeInTheDocument();
    });

    it("loads each sale detail and reports rejected detail requests", async () => {
        request.mockResolvedValueOnce({ id: 2, soldOn: "2026-03-04", totalCents: 2500, lines: [{ name: "Violet planter", quantity: 1, priceCents: 2500 }] });
        renderApp("/sales/2", { modules: [sales] });
        expect(await screen.findByRole("heading", { name: "Sale 2" })).toBeInTheDocument();
        expect(screen.getByText("2026-03-04")).toBeInTheDocument();
        expect(screen.getByText("1 x Violet planter")).toBeInTheDocument();
        expect(screen.getByText("25.00")).toBeInTheDocument();
        expect(screen.getByText("Total: 25.00")).toBeInTheDocument();
        cleanup();
        request.mockReset().mockRejectedValueOnce(new Error("Sale unavailable"));
        renderApp("/sales/2", { modules: [sales] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Sale unavailable");
    });
});
