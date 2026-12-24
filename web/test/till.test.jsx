import { cleanup, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import till from "../src/modules/till/index.jsx";
import { changeQuantity, sumUp } from "../src/modules/till/receipt-lines.js";
import { todayText } from "../src/today.js";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const pot = { id: 1, name: "Clay teapot", sku: "CLAY-01", priceCents: 1250, picture: "cup", color: "sand", categoryId: null };
const mug = { id: 2, name: "Clay mug", sku: "MUG-02", priceCents: 450, picture: "cup", color: "blue", categoryId: null };
function loaded(products = [pot], stock = [{ productId: 1, onHand: 10 }], categories = []) {
    request.mockResolvedValueOnce(products).mockResolvedValueOnce(stock).mockResolvedValueOnce(categories);
}

describe("Till", () => {
    it("registers the page and renders empty receipt and products", async () => {
        expect(till.menu).toEqual({ label: "Till", to: "/till", order: 5 });
        expect(till.routes[0].path).toBe("/till");
        loaded([], [], []);
        renderApp("/till", { modules: [till] });
        expect(await screen.findByRole("heading", { name: "Till" })).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "This sale" })).toBeInTheDocument();
        expect(screen.getByText("Tap a product to start.")).toBeInTheDocument();
        expect(screen.getByText("Nothing to sell here")).toBeInTheDocument();
        expect(screen.getByLabelText("Sale date")).toHaveValue(todayText());
    });

    it("adds taps, reflects available stock and searches by SKU", async () => {
        loaded([pot, mug], [{ productId: 1, onHand: 10 }, { productId: 2, onHand: 0 }]);
        renderApp("/till", { modules: [till] });
        const button = await screen.findByRole("button", { name: /Clay teapot/ });
        fireEvent.click(button); fireEvent.click(button);
        expect(screen.getByText("2 x 12.50")).toBeInTheDocument();
        expect(screen.getByText("2 items")).toBeInTheDocument();
        expect(screen.getAllByText("25.00")).toHaveLength(3);
        expect(screen.getByText("8 left")).toBeInTheDocument();
        const empty = screen.getByRole("button", { name: /Clay mug/ });
        expect(empty).toBeDisabled();
        expect(screen.getByText("None left")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Name or SKU"), { target: { value: "CLAY-01" } });
        expect(screen.getByRole("button", { name: /Clay teapot/ })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Clay mug/ })).not.toBeInTheDocument();
    });

    it("posts a sale, clears the receipt, reloads and links to the saved sale", async () => {
        loaded([pot]);
        request.mockResolvedValueOnce({ id: 6 }).mockResolvedValueOnce([pot]).mockResolvedValueOnce([{ productId: 1, onHand: 8 }]).mockResolvedValueOnce([]);
        renderApp("/till", { modules: [till] });
        fireEvent.click(await screen.findByRole("button", { name: /Clay teapot/ }));
        fireEvent.change(screen.getByLabelText("Sale date"), { target: { value: "2027-01-31" } });
        fireEvent.click(screen.getByRole("button", { name: "Finish sale" }));
        expect(await screen.findByRole("status")).toHaveTextContent("Sale 6 is saved.");
        expect(screen.getByRole("link", { name: "Open sale 6" })).toHaveAttribute("href", "/sales/6");
        expect(screen.getByText("Tap a product to start.")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/sales", { soldOn: "2027-01-31", lines: [{ productId: 1, quantity: 1 }] });
        fireEvent.click(screen.getByRole("button", { name: /Clay teapot/ }));
        expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it("shows empty sale and load or sale errors", async () => {
        loaded([]);
        request.mockRejectedValueOnce(new Error("Add at least one line"));
        renderApp("/till", { modules: [till] });
        fireEvent.click(await screen.findByRole("button", { name: "Finish sale" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Add at least one line");

        cleanup();
        request.mockReset().mockRejectedValueOnce(new Error("Products unavailable"));
        renderApp("/till", { modules: [till] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Products unavailable");
    });

    it("shows failed sale requests in a Notice", async () => {
        loaded([pot]);
        request.mockRejectedValueOnce(new Error("Sale failed"));
        renderApp("/till", { modules: [till] });
        fireEvent.click(await screen.findByRole("button", { name: "Finish sale" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Sale failed");
    });

    it("updates quantity and totals for receipt lines", () => {
        let lines = changeQuantity([], pot, 1);
        expect(lines[0]).toMatchObject({ id: 1, quantity: 1 });
        lines = changeQuantity(lines, pot, 1);
        expect(lines[0].quantity).toBe(2);
        expect(sumUp(lines)).toEqual({ itemCount: 2, totalCents: 2500 });
        lines = changeQuantity(lines, pot, -1);
        expect(lines[0].quantity).toBe(1);
        expect(changeQuantity(lines, pot, -1)).toEqual([]);
    });

    it("uses the browser local date", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2027, 0, 31, 23, 30));
        expect(todayText()).toBe("2027-01-31");
        vi.useRealTimers();
    });
});
