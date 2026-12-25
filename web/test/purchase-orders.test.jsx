import { cleanup, fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import purchaseOrders from "../src/modules/purchase-orders/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
const supplier = { id: 2, name: "Harbor Supply" };
const product = { id: 1, name: "Blue mug", priceCents: 700 };
const enter = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
async function loaded(orders = [], suppliers = [supplier], products = [product]) {
    request.mockResolvedValueOnce(orders).mockResolvedValueOnce(suppliers).mockResolvedValueOnce(products);
    renderApp("/purchase-orders", { modules: [purchaseOrders] });
    await screen.findByRole("heading", { name: "Purchase orders" });
}
function addLine() { enter("Product", "Blue mug"); enter("Quantity", "10"); enter("Cost price", "7.00"); fireEvent.click(screen.getByRole("button", { name: "Add line" })); }

describe("Purchase orders module", () => {
    it("exports menu order and opens the empty page", async () => {
        expect(purchaseOrders.menu).toEqual({ label: "Purchase orders", to: "/purchase-orders", order: 50 });
        expect(purchaseOrders.routes[0].path).toBe("/purchase-orders");
        request.mockResolvedValueOnce([]).mockResolvedValueOnce([]).mockResolvedValueOnce([]);
        renderApp("/", { modules: [purchaseOrders] });
        fireEvent.click(screen.getByRole("link", { name: "Purchase orders" }));
        expect(await screen.findByRole("heading", { name: "Purchase orders" })).toBeInTheDocument();
        expect(screen.getByText("No purchase orders yet")).toBeInTheDocument();
    });

    it("renders empty and populated supplier and product suggestions", async () => {
        await loaded([], [], []);
        expect(screen.getByLabelText("Supplier")).not.toHaveAttribute("list");
        expect(screen.getByLabelText("Product")).not.toHaveAttribute("list");
        expect(screen.getByRole("button", { name: "Add line" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Save draft" })).toBeInTheDocument();
        cleanup();
        await loaded();
        for (const [label, name] of [["Supplier", "Harbor Supply"], ["Product", "Blue mug"]]) {
            const list = document.getElementById(screen.getByLabelText(label).getAttribute("list"));
            expect([...list.options].map((option) => option.value)).toEqual([name]);
        }
    });

    it("adds/removes lines, clearing entry fields and validating unmatched products", async () => {
        await loaded();
        enter("Product", "Unknown item"); enter("Quantity", "10"); enter("Cost price", "7.00");
        fireEvent.click(screen.getByRole("button", { name: "Add line" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("No product with that name");
        addLine();
        expect(await screen.findByText("10 x Blue mug")).toBeInTheDocument();
        expect(screen.getByLabelText("Product")).toHaveValue("");
        expect(screen.getByLabelText("Quantity")).toHaveValue("");
        expect(screen.getByLabelText("Cost price")).toHaveValue("");
        fireEvent.click(screen.getByRole("button", { name: "Remove Blue mug" }));
        expect(screen.queryByText("10 x Blue mug")).not.toBeInTheDocument();
    });

    it("rejects empty or unmatched-supplier saves and saves then reloads a draft", async () => {
        await loaded();
        enter("Supplier", "Harbor Supply");
        fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Add at least one line");
        enter("Supplier", "Unknown supplier"); addLine();
        fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("No supplier with that name");
        enter("Supplier", "Harbor Supply");
        request.mockResolvedValueOnce({ id: 3 }).mockResolvedValueOnce([{ id: 3, supplierName: "Harbor Supply", status: "draft", totalCents: 7000 }]);
        fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
        expect(await screen.findByText("70.00")).toBeInTheDocument();
        expect(screen.getByText("draft")).toBeInTheDocument();
        expect(screen.getByText("Harbor Supply")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/purchase-orders", { supplierId: 2, lines: [{ productId: 1, quantity: 10, costCents: 700 }] });
    });

    it("retains typed values and lines on rejected save and reports rejected list loads", async () => {
        await loaded();
        addLine(); enter("Supplier", "Harbor Supply");
        request.mockRejectedValueOnce(new Error("Save unavailable"));
        fireEvent.click(screen.getByRole("button", { name: "Save draft" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Save unavailable");
        expect(screen.getByLabelText("Supplier")).toHaveValue("Harbor Supply");
        expect(screen.getByText("10 x Blue mug")).toBeInTheDocument();
        cleanup();
        request.mockReset().mockRejectedValueOnce(new Error("Orders unavailable")).mockRejectedValueOnce(new Error("Suppliers unavailable")).mockRejectedValueOnce(new Error("Products unavailable"));
        renderApp("/purchase-orders", { modules: [purchaseOrders] });
        expect(await screen.findByText("Orders unavailable")).toBeInTheDocument();
        expect(await screen.findByText("Suppliers unavailable")).toBeInTheDocument();
        expect(await screen.findByText("Products unavailable")).toBeInTheDocument();
    });

    it("links orders to details and shows supplier, lines, total, and draft action", async () => {
        const orders = [
            { id: 3, supplierName: "Harbor Supply", status: "draft", totalCents: 7000 },
            { id: 4, supplierName: "Harbor Supply", status: "sent", totalCents: 200 },
        ];
        await loaded(orders);
        expect(screen.getByRole("link", { name: "Order 3" })).toHaveAttribute("href", "/purchase-orders/3");
        expect(screen.getByRole("link", { name: "Order 4" })).toHaveAttribute("href", "/purchase-orders/4");
        request.mockResolvedValueOnce({ id: 3, supplierName: "Harbor Supply", status: "draft", totalCents: 7000, lines: [{ name: "Blue mug", quantity: 10, costCents: 700 }] });
        fireEvent.click(screen.getByRole("link", { name: "Order 3" }));
        expect(await screen.findByRole("heading", { name: "Order 3" })).toBeInTheDocument();
        expect(screen.getByText("Supplier: Harbor Supply")).toBeInTheDocument();
        expect(screen.getByText("10 x Blue mug")).toBeInTheDocument();
        expect(screen.getByText("Total: 70.00")).toBeInTheDocument();
        expect(screen.getByText("Status: draft")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Send order" })).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Receive order" })).not.toBeInTheDocument();
    });

    it("sends and receives with status-appropriate actions and reports action failures", async () => {
        request.mockResolvedValueOnce({ id: 8, supplierName: supplier.name, status: "draft", totalCents: 700, lines: [{ name: product.name, quantity: 1, costCents: 700 }] });
        renderApp("/purchase-orders/8", { modules: [purchaseOrders] });
        await screen.findByText("Status: draft");
        request.mockResolvedValueOnce({ status: "sent" }).mockResolvedValueOnce({ id: 8, supplierName: supplier.name, status: "sent", totalCents: 700, lines: [{ name: product.name, quantity: 1, costCents: 700 }] });
        fireEvent.click(screen.getByRole("button", { name: "Send order" }));
        expect(await screen.findByText("Status: sent")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Send order" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Receive order" })).toBeInTheDocument();
        request.mockRejectedValueOnce(new Error("Receive unavailable"));
        fireEvent.click(screen.getByRole("button", { name: "Receive order" }));
        expect(await screen.findByText("Receive unavailable")).toBeInTheDocument();
        expect(screen.getByText("Status: sent")).toBeInTheDocument();
        request.mockResolvedValueOnce({ status: "received" }).mockResolvedValueOnce({ id: 8, supplierName: supplier.name, status: "received", totalCents: 700, lines: [] });
        fireEvent.click(screen.getByRole("button", { name: "Receive order" }));
        expect(await screen.findByText("Status: received")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Send order" })).not.toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Receive order" })).not.toBeInTheDocument();
    });

    it("shows rejected detail load errors", async () => {
        request.mockRejectedValueOnce(new Error("Order not found"));
        renderApp("/purchase-orders/999999", { modules: [purchaseOrders] });
        expect(await screen.findByText("Order not found")).toBeInTheDocument();
    });
});
