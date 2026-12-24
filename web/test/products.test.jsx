import { cleanup, fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import products from "../src/modules/products/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

const mug = { id: 1, name: "Blue mug", sku: "MUG-1", priceCents: 1250, reorderLevel: 5, categoryId: 2, categoryName: "Drinks" };
const categories = [{ id: 2, name: "Drinks" }];

function enter(label, value) { fireEvent.change(screen.getByLabelText(label), { target: { value } }); }
function mockRequests(overrides = {}) {
    let currentProduct = mug;
    request.mockImplementation((method, path, body) => {
        if (overrides[`${method} ${path}`]) return overrides[`${method} ${path}`](body);
        if (method === "GET" && path === "/products") return Promise.resolve([]);
        if (method === "GET" && path === "/categories") return Promise.resolve([]);
        if (method === "GET" && path === "/products/1") return Promise.resolve(currentProduct);
        if (method === "PATCH") { currentProduct = { ...currentProduct, ...body }; return Promise.resolve(currentProduct); }
        if (method === "POST") return Promise.resolve(mug);
        return Promise.resolve([]);
    });
}
async function fillMug() {
    enter("Product name", "Blue mug"); enter("SKU", "MUG-1"); enter("Price", "12.50"); enter("Reorder level", "5");
    fireEvent.click(screen.getByRole("button", { name: "Add product" }));
}

describe("Products module", () => {
    it("exports the Products menu entry at order 10", () => {
        expect(products.menu).toEqual({ label: "Products", to: "/products", order: 10 });
        expect(products.routes[0].path).toBe("/products"); expect(products.routes[1].path).toBe("/products/:id");
    });
    it("shows an empty list and retains the four-field add form", async () => {
        mockRequests(); renderApp("/products", { modules: [products] });
        expect(await screen.findByText("No products yet")).toBeInTheDocument();
        for (const label of ["Product name", "SKU", "Price", "Reorder level"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add product" })).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("GET", "/products"); expect(request).toHaveBeenCalledWith("GET", "/categories");
    });
    it("shows category counts, order, column, and filter wrapper above the table", async () => {
        mockRequests({ "GET /products": () => Promise.resolve([mug, { ...mug, id: 3, name: "Loose", categoryId: null, categoryName: null }]), "GET /categories": () => Promise.resolve(categories) });
        renderApp("/products", { modules: [products] });
        const filters = await screen.findByRole("group", { name: "Show" });
        expect(filters.parentElement).toHaveClass("filters");
        const table = screen.getByRole("table"); expect(filters.parentElement.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(within(table).getAllByRole("columnheader").map((x) => x.textContent)).toEqual(["Product", "SKU", "Category", "Price", "Reorder level"]);
        expect(screen.getByText("Drinks 1")).toBeInTheDocument(); expect(screen.getByText("No category 1")).toBeInTheDocument();
        expect(within(filters).getAllByRole("radio").map((x) => x.parentElement.textContent)).toEqual(["Everything 2", "Drinks 1", "No category 1"]);
        expect(screen.getByText("No category", { selector: "td" })).toBeInTheDocument();
    });
    it("filters, updates query, and retains selection after reload; unknown shows everything", async () => {
        mockRequests({ "GET /products": () => Promise.resolve([mug, { ...mug, id: 3, name: "Stationery", categoryId: null }]), "GET /categories": () => Promise.resolve(categories) });
        const view = renderApp("/products?category=unknown", { modules: [products] });
        expect(await screen.findByText("Stationery")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("radio", { name: "Drinks 1" }));
        expect(await screen.findByText("Blue mug")).toBeInTheDocument(); expect(screen.queryByText("Stationery")).not.toBeInTheDocument();
        expect(window.location.search).toBe("?category=2");
        view.unmount(); renderApp("/products?category=2", { modules: [products] });
        expect(await screen.findByText("Blue mug")).toBeInTheDocument(); expect(screen.queryByText("Stationery")).not.toBeInTheDocument();
    });
    it("shows the empty category message", async () => {
        mockRequests({ "GET /categories": () => Promise.resolve(categories) });
        renderApp("/products?category=2", { modules: [products] });
        expect(await screen.findByText("Nothing in this category")).toBeInTheDocument();
        expect(screen.getByText("Open a product to give it this category.")).toBeInTheDocument();
    });
    it("posts cents and refreshes after creation", async () => {
        mockRequests({ "GET /products": vi.fn().mockResolvedValueOnce([]).mockResolvedValueOnce([mug]) });
        renderApp("/products", { modules: [products] }); await screen.findByText("No products yet"); await fillMug(); await screen.findByText("Blue mug");
        expect(request).toHaveBeenCalledWith("POST", "/products", { name: "Blue mug", sku: "MUG-1", priceCents: 1250, reorderLevel: 5 });
        expect(screen.getByLabelText("Product name")).toHaveValue("");
    });
    it("retains form values and displays a rejected create request", async () => {
        mockRequests({ "POST /products": () => Promise.reject(new Error("Could not save product")) }); renderApp("/products", { modules: [products] }); await screen.findByText("No products yet");
        enter("Product name", "Blue mug"); fireEvent.click(screen.getByRole("button", { name: "Add product" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not save product"); expect(screen.getByLabelText("Product name")).toHaveValue("Blue mug");
    });
    it("shows duplicate SKU errors and retains submitted values", async () => {
        mockRequests({ "POST /products": () => Promise.reject(new Error("SKU already in use")) }); renderApp("/products", { modules: [products] }); await screen.findByText("No products yet");
        enter("Product name", "Second mug"); fireEvent.click(screen.getByRole("button", { name: "Add product" })); expect(await screen.findByRole("alert")).toHaveTextContent("SKU already in use");
        expect(screen.getByLabelText("Product name")).toHaveValue("Second mug");
    });
    it("edits category and submits number or null", async () => {
        mockRequests({ "GET /categories": () => Promise.resolve(categories) }); renderApp("/products/1", { modules: [products] });
        const category = await screen.findByRole("group", { name: "Category" });
        expect(category.compareDocumentPosition(screen.getByLabelText("Reorder level")) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
        expect(within(category).getAllByRole("radio")[0].parentElement).toHaveTextContent("No category");
        fireEvent.click(screen.getByRole("radio", { name: "No category" })); fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        await screen.findByText("Saved"); expect(request).toHaveBeenCalledWith("PATCH", "/products/1", expect.objectContaining({ categoryId: null }));
        cleanup();
        mockRequests({ "GET /products/1": () => Promise.resolve({ ...mug, categoryId: null }), "GET /categories": () => Promise.resolve(categories) });
        renderApp("/products/1", { modules: [products] }); await screen.findByLabelText("Product name");
        fireEvent.click(within(screen.getByRole("group", { name: "Category" })).getByRole("radio", { name: "Drinks" })); fireEvent.click(screen.getByRole("button", { name: "Save changes" })); await screen.findByText("Saved");
        expect(request).toHaveBeenCalledWith("PATCH", "/products/1", expect.objectContaining({ categoryId: 2 }));
    });
    it("archives and restores a product", async () => {
        mockRequests(); renderApp("/products/1", { modules: [products] });
        fireEvent.click(await screen.findByRole("button", { name: "Archive product" })); expect(await screen.findByText("This product is archived")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Restore product" })); expect(await screen.findByRole("button", { name: "Archive product" })).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("PATCH", "/products/1", { archived: true }); expect(request).toHaveBeenCalledWith("PATCH", "/products/1", { archived: false });
    });
    it("retains detail values on a rejected save", async () => {
        mockRequests({ "PATCH /products/1": () => Promise.reject(new Error("SKU already in use")) }); renderApp("/products/1", { modules: [products] }); await screen.findByLabelText("Product name");
        enter("Product name", "Edited mug"); fireEvent.click(screen.getByRole("button", { name: "Save changes" })); expect(await screen.findByRole("alert")).toHaveTextContent("SKU already in use"); expect(screen.getByLabelText("Product name")).toHaveValue("Edited mug");
    });
    it("displays a rejected list request", async () => {
        mockRequests({ "GET /products": () => Promise.reject(new Error("Could not load products")) }); renderApp("/products", { modules: [products] }); expect(await screen.findByRole("alert")).toHaveTextContent("Could not load products");
    });
});
