import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router";
import { request } from "../src/api.js";
import products from "../src/modules/products/index.jsx";
import ProductCard from "../src/modules/products/ProductCard.jsx";
import ProductPicture, { colorNames, pictureNames } from "../src/components/ProductPicture.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

afterEach(() => window.localStorage.clear());

const mug = { id: 1, name: "Blue mug", sku: "MUG-1", priceCents: 1250, reorderLevel: 5, categoryId: 2, categoryName: "Drinks", picture: "box", color: "sand" };
const categories = [{ id: 2, name: "Drinks" }];

function enter(label, value) { fireEvent.change(screen.getByLabelText(label), { target: { value } }); }
function mockRequests(overrides = {}) {
    let currentProduct = mug;
    request.mockImplementation((method, path, body) => {
        if (overrides[`${method} ${path}`]) return overrides[`${method} ${path}`](body);
        if (method === "GET" && path === "/products") return Promise.resolve([]);
        if (method === "GET" && path === "/categories") return Promise.resolve([]);
        if (method === "GET" && path === "/stock") return Promise.resolve([]);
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
        expect(request).toHaveBeenCalledWith("GET", "/products"); expect(request).toHaveBeenCalledWith("GET", "/categories"); expect(request).toHaveBeenCalledWith("GET", "/stock");
    });
    it("shows category counts and shelf cards with filter wrapper", async () => {
        mockRequests({ "GET /products": () => Promise.resolve([mug, { ...mug, id: 3, name: "Loose", categoryId: null, categoryName: null }]), "GET /categories": () => Promise.resolve(categories) });
        renderApp("/products", { modules: [products] });
        const filters = await screen.findByRole("group", { name: "Show" });
        expect(filters.parentElement).toHaveClass("filters");
        const shelf = screen.getByRole("list"); expect(shelf).toHaveClass("shelf"); expect(filters.parentElement.compareDocumentPosition(shelf) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(within(shelf).getAllByRole("listitem")).toHaveLength(2); expect(screen.getByText("2 on the shelves, 2 to order")).toBeInTheDocument();
        expect(screen.getByText("Drinks 1")).toBeInTheDocument(); expect(screen.getByText("No category 1")).toBeInTheDocument();
        expect(within(filters).getAllByRole("radio").map((x) => x.parentElement.textContent)).toEqual(["Everything 2", "Drinks 1", "No category 1", "To order 2"]);
        expect(screen.getByText("Loose")).toBeInTheDocument();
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
    it("searches names and SKUs without changing Show counts and switches between shelf and list", async () => {
        const second = { ...mug, id: 3, name: "Oak tray", sku: "OT1", categoryId: null, categoryName: null, priceCents: 425, reorderLevel: 1 };
        mockRequests({ "GET /products": () => Promise.resolve([mug, second]), "GET /stock": () => Promise.resolve([{ productId: 1, onHand: 3, low: true }, { productId: 3, onHand: 8, low: false }]) });
        renderApp("/products", { modules: [products] });
        expect(await screen.findByText("Blue mug")).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "Everything 2" })).toBeInTheDocument();
        enter("Find a product", "oak");
        expect(screen.getByText("Oak tray")).toBeInTheDocument();
        expect(screen.queryByText("Blue mug")).not.toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "Everything 2" })).toBeInTheDocument();
        enter("Find a product", "mug-1");
        expect(screen.getByText("Blue mug")).toBeInTheDocument();
        expect(screen.queryByText("Oak tray")).not.toBeInTheDocument();
        fireEvent.click(screen.getByRole("radio", { name: "List" }));
        expect(screen.getByRole("table")).toBeInTheDocument();
        expect(within(screen.getByRole("table")).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["Product", "SKU", "Category", "Price", "Left", "Order at"]);
        expect(screen.getByRole("link", { name: "Blue mug" })).toHaveAttribute("href", "/products/1");
        expect(screen.getByText("12.50")).toBeInTheDocument();
        expect(screen.getByText("3, order now")).toHaveClass("low");
        expect(screen.getByText("5")).toBeInTheDocument();
        enter("Find a product", "oak");
        expect(screen.getByText("No category")).toBeInTheDocument();
        expect(screen.getByText("4.25")).toBeInTheDocument();
        expect(screen.getByText("8 left")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("radio", { name: "Shelf" }));
        expect(screen.getByText("each")).toBeInTheDocument();
        expect(screen.queryByText("Order at")).not.toBeInTheDocument();
    });
    it("shows the updated hint when no product matches", async () => {
        mockRequests({ "GET /products": () => Promise.resolve([mug]) });
        renderApp("/products", { modules: [products] });
        await screen.findByText("Blue mug");
        enter("Find a product", "no match");
        expect(screen.getByText("Nothing here")).toBeInTheDocument();
        expect(screen.getByText("Choose Everything or change the words to find.")).toBeInTheDocument();
    });
    it("shows the empty category message", async () => {
        mockRequests({ "GET /categories": () => Promise.resolve(categories) });
        renderApp("/products?category=2", { modules: [products] });
        expect(await screen.findByText("No products yet")).toBeInTheDocument();
        expect(screen.getByText("Add your first product with the form on this page.")).toBeInTheDocument();
    });
    it("renders stock-aware card structure and stock widths", () => {
        const { container } = render(<MemoryRouter><ProductCard product={mug} onHand={10} low={false} /></MemoryRouter>);
        const card = container.querySelector("li.product-card");
        expect(card.firstElementChild).toHaveClass("product-picture");
        expect(card.children[1]).toHaveClass("product-facts");
        expect(within(card).getByRole("link", { name: "Blue mug" })).toHaveClass("product-name");
        expect(within(card).getByText("MUG-1")).toBeInTheDocument();
        expect(within(card).getByText("10 left")).toBeInTheDocument();
        expect(within(card).getByText("12.50")).toBeInTheDocument();
        expect(within(card).getByText("each")).toBeInTheDocument();
        expect(card.querySelector(".stock-bar")).toHaveAttribute("data-low", "false");
        expect(card.querySelector(".stock-bar span")).toHaveStyle({ width: "50%" });
        expect(render(<MemoryRouter><ProductCard product={{ ...mug, reorderLevel: 1 }} onHand={8} /></MemoryRouter>).container.querySelector(".stock-bar span")).toHaveStyle({ width: "100%" });
        expect(render(<MemoryRouter><ProductCard product={{ ...mug, reorderLevel: 0 }} onHand={2} /></MemoryRouter>).container.querySelector(".stock-bar span")).toHaveStyle({ width: "100%" });
        const zero = render(<MemoryRouter><ProductCard product={{ ...mug, reorderLevel: 0 }} onHand={0} low /></MemoryRouter>).container.querySelector("li");
        expect(zero.querySelector(".stock-bar span")).toHaveStyle({ width: "0%" });
        expect(zero.querySelector(".stock-bar")).toHaveAttribute("data-low", "true");
        expect(within(zero).getByText("0 left, order now")).toHaveClass("low");
        expect(zero.querySelector(".price-tag").firstElementChild.tagName).toBe("STRONG");
        expect(zero.querySelector(".price-tag").lastElementChild).toHaveTextContent("each");
    });
    it("shows an empty low-stock choice and keeps filters when there are no categories", async () => {
        mockRequests({ "GET /products": () => Promise.resolve([mug]), "GET /stock": () => Promise.resolve([{ productId: mug.id, onHand: 9, low: false }]) });
        renderApp("/products?category=low", { modules: [products] });
        expect(await screen.findByText("Nothing here")).toBeInTheDocument();
        expect(screen.getByText("Choose Everything or change the words to find.")).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "Everything 1" })).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "To order 0" })).toBeChecked();
    });
    it("filters low stock and retains the filter when there are no categories", async () => {
        const low = { ...mug, id: 5, name: "Low", reorderLevel: 4 };
        const stocked = { ...mug, id: 6, name: "Stocked", reorderLevel: 4 };
        mockRequests({ "GET /products": () => Promise.resolve([low, stocked]), "GET /stock": () => Promise.resolve([{ productId: 5, onHand: 1, low: true }, { productId: 6, onHand: 8, low: false }]) });
        renderApp("/products", { modules: [products] });
        expect(await screen.findByText("2 on the shelves, 1 to order")).toBeInTheDocument();
        expect(screen.getByText("1 left, order now")).toBeInTheDocument();
        expect(screen.getByText("8 left")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("radio", { name: "To order 1" }));
        expect(screen.getByText("Low")).toBeInTheDocument(); expect(screen.queryByText("Stocked")).not.toBeInTheDocument();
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
    it("exports ordered picture and color names and exact picture paths", () => {
        expect(pictureNames).toEqual(["box", "bag", "bottle", "cup", "apple", "soap", "notebook", "pen", "gift", "shirt", "plant", "candle"]);
        expect(colorNames).toEqual(["sand", "green", "orange", "blue", "violet", "teal", "pink", "gray"]);
        const paths = ["M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10", "M7 7c-2 3-3 6-3 9a4 4 0 0 0 4 5h8a4 4 0 0 0 4-5c0-3-1-6-3-9zM8 3h8l-1.5 4h-5z", "M10 2h4v5l2 3v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V10l2-3zM8 14h8", "M4 8h13v7a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zM17 10h2a2.5 2.5 0 0 1 0 5h-2M8 2v3M12 2v3", "M12 7c-2-2-7-1.5-7 4.5C5 16 8 21 10 21c1 0 1.3-.5 2-.5s1 .5 2 .5c2 0 5-5 5-9.5C19 5.5 14 5 12 7zM12 7c0-2 1-4 3-4", "M7 11h10a4 4 0 0 1 4 4v1a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-1a4 4 0 0 1 4-4zM7 6a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M14 4a1.3 1.3 0 1 0 2.6 0a1.3 1.3 0 1 0 -2.6 0", "M6 3h13v18H6zM9 3v18M12 8h4M12 12h4M3.5 7H6M3.5 12H6M3.5 17H6", "M4 20l1-5L16 4l4 4L9 19zM13.5 6.5l4 4", "M3 9h18v4H3zM5 13h14v8H5zM12 9v12M12 9S10 3 7.5 4.5 9 9 12 9zM12 9s2-6 4.5-4.5S15 9 12 9z", "M8 3L3 6l2 4 2-1v12h10V9l2 1 2-4-5-3a4 4 0 0 1-8 0z", "M7 14h10l-1.5 7h-7zM12 14V8M12 8c0-3 2-5 5-5 0 3-2 5-5 5zM12 11c0-2.5-2-4-5-4 0 2.5 2 4 5 4z", "M8 10h8v11H8zM12 10V7M12 1.5c1.5 1.8 2 2.6 2 3.5a2 2 0 0 1-4 0c0-.9.5-1.7 2-3.5z"];
        expect(paths).toHaveLength(pictureNames.length);
        for (const [index, name] of pictureNames.entries()) {
            const { container, unmount } = render(<ProductPicture picture={name} color="sand" />);
            expect(container.querySelector("path")).toHaveAttribute("d", paths[index]);
            expect(container.querySelector(".product-picture")).toHaveAttribute("aria-hidden", "true");
            expect(container.querySelector("svg")).toHaveAttribute("viewBox", "0 0 24 24");
            unmount();
        }
        const { container } = render(<ProductPicture picture="cup" color="green" />);
        expect(container.querySelector(".product-picture")).toHaveAttribute("data-color", "green");
        expect(container.querySelector(".product-picture").children).toHaveLength(1);
        expect(container.querySelector("svg").children).toHaveLength(1);
    });
    it("renders product picture, ordered controls, defaults, and persists selections", async () => {
        mockRequests();
        const { container } = renderApp("/products/1", { modules: [products] });
        const title = await screen.findByRole("heading", { name: "Blue mug" });
        const wrapper = container.querySelector(".product-title");
        expect(wrapper.firstElementChild).toHaveClass("product-picture");
        expect(wrapper.lastElementChild).toBe(title);
        expect(wrapper.firstElementChild).toHaveAttribute("data-color", "sand");
        expect(wrapper.firstElementChild.querySelector("svg")).toHaveAttribute("viewBox", "0 0 24 24");
        expect(screen.getByRole("radio", { name: "Sand" })).toBeChecked();
        expect(screen.getByRole("radio", { name: "Box" })).toBeChecked();
        expect(within(screen.getByRole("group", { name: "Color" })).getAllByRole("radio")).toHaveLength(8);
        expect(within(screen.getByRole("group", { name: "Picture" })).getAllByRole("radio")).toHaveLength(12);
        expect(screen.getByRole("radio", { name: "Green" }).parentElement.querySelector(".color-dot")).toHaveAttribute("data-color", "green");
        fireEvent.click(screen.getByRole("radio", { name: "Green" }));
        expect(within(screen.getByRole("group", { name: "Picture" })).getAllByRole("radio")[0].parentElement.querySelector(".product-picture")).toHaveAttribute("data-color", "green");
        fireEvent.click(screen.getByRole("radio", { name: "Cup" }));
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        await screen.findByText("Saved");
        expect(request).toHaveBeenCalledWith("PATCH", "/products/1", expect.objectContaining({ picture: "cup", color: "green" }));
        await vi.waitFor(() => expect(screen.getByRole("radio", { name: "Cup" })).toBeChecked());
        expect(screen.getByRole("radio", { name: "Green" })).toBeChecked();
    });
    it("displays a rejected list request", async () => {
        mockRequests({ "GET /products": () => Promise.reject(new Error("Could not load products")) }); renderApp("/products", { modules: [products] }); expect(await screen.findByRole("alert")).toHaveTextContent("Could not load products");
    });
});
