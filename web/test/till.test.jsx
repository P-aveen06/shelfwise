import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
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
        const button = await screen.findByRole("button", { name: /^Clay teapot/ });
        fireEvent.click(button); fireEvent.click(button);
        expect(screen.getByText("2 x 12.50")).toBeInTheDocument();
        expect(screen.getByText("2 items")).toBeInTheDocument();
        expect(screen.getAllByText("25.00")).toHaveLength(3);
        expect(screen.getByText("8 left")).toBeInTheDocument();
        const empty = screen.getByRole("button", { name: /Clay mug/ });
        expect(empty).toBeDisabled();
        expect(screen.getByText("None left")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Name or SKU"), { target: { value: "CLAY-01" } });
        expect(screen.getAllByRole("button", { name: /Clay teapot/ })[0]).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: /Clay mug/ })).not.toBeInTheDocument();
    });

    it("offers cash choices, calculates change, and rejects insufficient or invalid amounts", async () => {
        request.mockReset().mockImplementation(async (_method, path) => {
            if (path === "/products") return [pot];
            if (path === "/stock") return [{ productId: 1, onHand: 5 }];
            if (path === "/categories") return [];
            if (path === "/sales") return { id: 10 };
            return [];
        });
        renderApp("/till", { modules: [till] });
        fireEvent.click(await screen.findByRole("button", { name: /Clay teapot/ }));
        fireEvent.click(screen.getByRole("button", { name: "One more Clay teapot" }));
        expect(screen.getByRole("button", { name: "Take 25.00 in cash" })).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "Exact" })).toBeChecked();
        expect(screen.queryByRole("radio", { name: "10" })).not.toBeInTheDocument();
        expect(screen.queryByRole("radio", { name: "20" })).not.toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "50" })).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "100" })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("radio", { name: "50" }));
        expect(screen.getByText("Change to give").parentElement).toHaveTextContent("25.00");
        fireEvent.click(screen.getByRole("radio", { name: "Other" }));
        fireEvent.change(screen.getByLabelText("Amount given"), { target: { value: "10" } });
        expect(screen.getByText("0.00")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Take 25.00 in cash" }));
        expect(await screen.findByText("That is not enough")).toBeInTheDocument();
        await waitFor(() => expect(screen.getByRole("button", { name: "Take 25.00 in cash" })).toBeEnabled());
        expect(request).not.toHaveBeenCalledWith("POST", "/sales", expect.anything());
        fireEvent.change(screen.getByLabelText("Amount given"), { target: { value: "not a number" } });
        fireEvent.click(screen.getByRole("button", { name: "Take 25.00 in cash" }));
        expect(screen.getByText("That is not enough")).toBeInTheDocument();
        await waitFor(() => expect(screen.getByRole("button", { name: "Take 25.00 in cash" })).toBeEnabled());
        expect(request).not.toHaveBeenCalledWith("POST", "/sales", expect.anything());
        fireEvent.change(screen.getByLabelText("Amount given"), { target: { value: "30" } });
        expect(screen.getByText("5.00")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Take 25.00 in cash" }));
        expect(request).toHaveBeenCalledWith("POST", "/sales", expect.anything());
        expect(await screen.findByRole("status")).toHaveTextContent("Sale 10 is saved. Give back 5.00.");
        expect(screen.getByRole("radio", { name: "Exact" })).toBeChecked();
    });

    it("accepts a note and returns change", async () => {
        request.mockReset().mockImplementation(async (_method, path) => {
            if (path === "/products") return [{ ...pot, priceCents: 1996 }];
            if (path === "/stock") return [{ productId: 1, onHand: 10 }];
            if (path === "/categories") return [];
            if (path === "/sales") return { id: 11 };
            return [];
        });
        renderApp("/till", { modules: [till] });
        fireEvent.click(await screen.findByRole("button", { name: /Clay teapot/ }));
        expect(screen.getByRole("radio", { name: "Exact" })).toBeChecked();
        fireEvent.click(screen.getByRole("radio", { name: "20" }));
        expect(screen.getByText("0.04")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Take 19.96 in cash" }));
        expect(await screen.findByRole("status")).toHaveTextContent("Sale 11 is saved. Give back 0.04.");
    });

    it("posts a sale, clears the receipt, reloads and links to the saved sale", async () => {
        loaded([pot]);
        request.mockResolvedValueOnce({ id: 6 }).mockResolvedValueOnce([pot]).mockResolvedValueOnce([{ productId: 1, onHand: 8 }]).mockResolvedValueOnce([]);
        renderApp("/till", { modules: [till] });
        fireEvent.click(await screen.findByRole("button", { name: /Clay teapot/ }));
        fireEvent.change(screen.getByLabelText("Sale date"), { target: { value: "2027-01-31" } });
        fireEvent.click(screen.getByRole("button", { name: "Take 12.50 in cash" }));
        expect(await screen.findByRole("status")).toHaveTextContent("Sale 6 is saved. Give back 0.00.");
        expect(screen.getByRole("link", { name: "Open sale 6" })).toHaveAttribute("href", "/sales/6");
        expect(screen.getByText("Tap a product to start.")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/sales", { soldOn: "2027-01-31", lines: [{ productId: 1, quantity: 1 }], discountCode: null });
        fireEvent.click(screen.getByRole("button", { name: /Clay teapot/ }));
        expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it("shows empty sale and load or sale errors", async () => {
        loaded([]);
        request.mockRejectedValueOnce(new Error("Add at least one line"));
        renderApp("/till", { modules: [till] });
        fireEvent.click(await screen.findByRole("button", { name: "Take 0.00 in cash" }));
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
        fireEvent.click(await screen.findByRole("button", { name: "Take 0.00 in cash" }));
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

    it("changes receipt quantity and reports stock limits", async () => {
        loaded([pot], [{ productId: 1, onHand: 1 }]);
        renderApp("/till", { modules: [till] });
        fireEvent.click(await screen.findByRole("button", { name: /Clay teapot/ }));
        fireEvent.click(screen.getByRole("button", { name: "One more Clay teapot" }));
        expect(screen.getByText("1 x 12.50")).toBeInTheDocument();
        expect(screen.getByRole("alert")).toHaveTextContent("Not enough stock");
        fireEvent.click(screen.getByRole("button", { name: "One less Clay teapot" }));
        expect(screen.getByText("Tap a product to start.")).toBeInTheDocument();
    });

    it("checks, reapplies on receipt changes and removes a discount code", async () => {
        loaded([pot], [{ productId: 1, onHand: 3 }]);
        request.mockResolvedValueOnce({ discountCents: 125, payCents: 1125 })
            .mockResolvedValueOnce({ discountCents: 250, payCents: 2250 });
        renderApp("/till", { modules: [till] });
        fireEvent.click(await screen.findByRole("button", { name: /Clay teapot/ }));
        fireEvent.change(screen.getByLabelText("Discount code"), { target: { value: "SPRING" } });
        fireEvent.click(screen.getByRole("button", { name: "Use code" }));
        expect(await screen.findByText("Code SPRING")).toBeInTheDocument();
        expect(screen.getByText("-1.25")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/discounts/check", { code: "SPRING", totalCents: 1250, date: todayText() });
        fireEvent.click(screen.getByRole("button", { name: "One more Clay teapot" }));
        expect(await screen.findByText("-2.50")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Remove code SPRING" }));
        expect(screen.getByLabelText("Discount code")).toBeInTheDocument();
        expect(screen.queryByText("-1.25")).not.toBeInTheDocument();
    });

    it("shows discount-check errors and sends null discount code on sale", async () => {
        loaded([pot]);
        request.mockRejectedValueOnce(new Error("Code not found"));
        request.mockResolvedValueOnce({ id: 8 }).mockResolvedValueOnce([pot]).mockResolvedValueOnce([{ productId: 1, onHand: 9 }]).mockResolvedValueOnce([]);
        renderApp("/till", { modules: [till] });
        fireEvent.change(await screen.findByLabelText("Discount code"), { target: { value: "UNKNOWN" } });
        fireEvent.click(screen.getByRole("button", { name: "Use code" }));
        expect(await screen.findByText("Code not found")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: /Clay teapot/ }));
        fireEvent.click(screen.getByRole("button", { name: "Take 12.50 in cash" }));
        expect(await screen.findByRole("status")).toHaveTextContent("Sale 8 is saved. Give back 0.00.");
        expect(request).toHaveBeenCalledWith("POST", "/sales", { soldOn: todayText(), lines: [{ productId: 1, quantity: 1 }], discountCode: null });
        expect(screen.getByLabelText("Discount code")).toBeInTheDocument();
    });

    it("shows an API message when an applied code becomes invalid after a date change", async () => {
        loaded([pot], [{ productId: 1, onHand: 3 }]);
        request.mockResolvedValueOnce({ discountCents: 125, payCents: 1125 })
            .mockRejectedValueOnce(new Error("Code is not valid on this date"));
        renderApp("/till", { modules: [till] });
        fireEvent.click(await screen.findByRole("button", { name: /Clay teapot/ }));
        fireEvent.change(screen.getByLabelText("Discount code"), { target: { value: "SPRING" } });
        fireEvent.click(screen.getByRole("button", { name: "Use code" }));
        expect(await screen.findByText("Code SPRING")).toBeInTheDocument();
        fireEvent.change(screen.getByLabelText("Sale date"), { target: { value: "2028-01-01" } });
        expect(await screen.findByText("Code is not valid on this date")).toBeInTheDocument();
    });

    it("sends updated discount-check payloads after receipt and date changes", async () => {
        loaded([pot], [{ productId: 1, onHand: 3 }]);
        request.mockResolvedValue({ discountCents: 250, payCents: 2250 });
        renderApp("/till", { modules: [till] });
        fireEvent.click(await screen.findByRole("button", { name: /Clay teapot/ }));
        fireEvent.change(screen.getByLabelText("Discount code"), { target: { value: "SPRING" } });
        fireEvent.click(screen.getByRole("button", { name: "Use code" }));
        expect(await screen.findByText("Code SPRING")).toBeInTheDocument();

        fireEvent.click(screen.getByRole("button", { name: "One more Clay teapot" }));
        await screen.findByText("-2.50");
        expect(request).toHaveBeenCalledWith("POST", "/discounts/check", {
            code: "SPRING", totalCents: 2500, date: todayText(),
        });

        fireEvent.change(screen.getByLabelText("Sale date"), { target: { value: "2027-06-01" } });
        await screen.findByText("-2.50");
        expect(request).toHaveBeenCalledWith("POST", "/discounts/check", {
            code: "SPRING", totalCents: 2500, date: "2027-06-01",
        });
    });

    it("sends the applied discount code and clears it after a successful sale", async () => {
        loaded([pot]);
        request.mockResolvedValueOnce({ discountCents: 125, payCents: 1125 })
            .mockResolvedValueOnce({ id: 9 })
            .mockResolvedValueOnce([pot])
            .mockResolvedValueOnce([{ productId: 1, onHand: 9 }])
            .mockResolvedValueOnce([]);
        renderApp("/till", { modules: [till] });
        fireEvent.click(await screen.findByRole("button", { name: /Clay teapot/ }));
        fireEvent.change(screen.getByLabelText("Discount code"), { target: { value: "SPRING" } });
        fireEvent.click(screen.getByRole("button", { name: "Use code" }));
        expect(await screen.findByText("Code SPRING")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Take 11.25 in cash" }));
        expect(await screen.findByRole("status")).toHaveTextContent("Sale 9 is saved. Give back 0.00.");
        expect(request).toHaveBeenCalledWith("POST", "/sales", {
            soldOn: todayText(), lines: [{ productId: 1, quantity: 1 }], discountCode: "SPRING",
        });
        expect(screen.getByLabelText("Discount code")).toBeInTheDocument();
    });

    it("uses the browser local date", () => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date(2027, 0, 31, 23, 30));
        expect(todayText()).toBe("2027-01-31");
        vi.useRealTimers();
    });
});
