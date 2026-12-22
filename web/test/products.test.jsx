import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import products from "../src/modules/products/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const mug = { id: 1, name: "Blue mug", sku: "MUG-1", priceCents: 1250, reorderLevel: 5 };

function enter(label, value) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

async function fillMug() {
    enter("Product name", "Blue mug");
    enter("SKU", "MUG-1");
    enter("Price", "12.50");
    enter("Reorder level", "5");
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
}

describe("Products module", () => {
    it("exports the Products menu entry at order 10", () => {
        expect(products.menu).toEqual({ label: "Products", to: "/products", order: 10 });
        expect(products.routes[0].path).toBe("/products");
    });

    it("shows an empty list and the add form", async () => {
        request.mockResolvedValueOnce([]);
        renderApp("/products", { modules: [products] });
        expect(await screen.findByRole("heading", { name: "Products" })).toBeInTheDocument();
        expect(await screen.findByText("No products yet")).toBeInTheDocument();
        for (const label of ["Product name", "SKU", "Price", "Reorder level"]) {
            expect(screen.getByLabelText(label)).toBeInTheDocument();
        }
        expect(screen.getByRole("button", { name: "Add product" })).toBeInTheDocument();
    });

    it("renders a populated list with formatted price", async () => {
        request.mockResolvedValueOnce([mug]);
        renderApp("/products", { modules: [products] });
        expect(await screen.findByText("Blue mug")).toBeInTheDocument();
        expect(screen.getByText("MUG-1")).toBeInTheDocument();
        expect(screen.getByText("12.50")).toBeInTheDocument();
    });

    it("posts price as cents and refreshes the list after creation", async () => {
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(mug).mockResolvedValueOnce([mug]);
        renderApp("/products", { modules: [products] });
        await screen.findByText("No products yet");
        await fillMug();
        await screen.findByText("Blue mug");
        expect(request).toHaveBeenNthCalledWith(2, "POST", "/products", {
            name: "Blue mug", sku: "MUG-1", priceCents: 1250, reorderLevel: 5,
        });
        expect(request).toHaveBeenNthCalledWith(3, "GET", "/products");
        await waitFor(() => expect(screen.getByLabelText("Product name")).toHaveValue(""));
    });

    it("retains form values and displays a rejected create request", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("Could not save product"));
        renderApp("/products", { modules: [products] });
        await screen.findByText("No products yet");
        enter("Product name", "Blue mug");
        enter("SKU", "MUG-1");
        enter("Price", "12.50");
        enter("Reorder level", "5");
        fireEvent.click(screen.getByRole("button", { name: "Add product" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not save product");
        expect(screen.getByLabelText("Product name")).toHaveValue("Blue mug");
        expect(screen.getByLabelText("SKU")).toHaveValue("MUG-1");
        expect(screen.getByLabelText("Price")).toHaveValue("12.50");
        expect(screen.getByLabelText("Reorder level")).toHaveValue("5");
    });

    it("shows duplicate SKU errors and retains the submitted values", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("SKU already in use"));
        renderApp("/products", { modules: [products] });
        await screen.findByText("No products yet");
        enter("Product name", "Second mug");
        enter("SKU", "MUG-1");
        enter("Price", "8.00");
        enter("Reorder level", "2");
        fireEvent.click(screen.getByRole("button", { name: "Add product" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("SKU already in use");
        expect(screen.getByLabelText("Product name")).toHaveValue("Second mug");
        expect(screen.getByLabelText("SKU")).toHaveValue("MUG-1");
        expect(screen.getByLabelText("Price")).toHaveValue("8.00");
        expect(screen.getByLabelText("Reorder level")).toHaveValue("2");
    });

    it("displays a rejected list request", async () => {
        request.mockRejectedValueOnce(new Error("Could not load products"));
        renderApp("/products", { modules: [products] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not load products");
    });
});
