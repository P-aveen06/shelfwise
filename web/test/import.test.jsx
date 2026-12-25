import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import importModule from "../src/modules/import/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

afterEach(() => vi.clearAllMocks());
const good = { line: 1, name: "Blue mug", sku: "MUG-1", priceCents: 1250, reorderLevel: 5, problem: null };
function setup(overrides = {}) {
    request.mockImplementation((method, path, body) => {
        if (overrides[`${method} ${path}`]) return overrides[`${method} ${path}`](body);
        if (path === "/product-import/preview") return Promise.resolve({ rows: [good] });
        if (path === "/product-import") return Promise.resolve({ rows: [good], addedCount: 1, skippedCount: 0 });
        return Promise.resolve([]);
    });
}
function fill(text) { fireEvent.change(screen.getByLabelText("Rows"), { target: { value: text } }); }

describe("Paste rows", () => {
    it("exports ordered menu metadata and opens with controls", () => {
        setup();
        expect(importModule.menu).toEqual({ label: "Paste rows", to: "/import", order: 150 });
        renderApp("/", { modules: [importModule] });
        fireEvent.click(screen.getByRole("link", { name: "Paste rows" }));
        expect(screen.getByRole("heading", { name: "Paste rows" })).toBeInTheDocument();
        expect(screen.getByLabelText("Rows")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Check rows" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add good rows" })).toBeInTheDocument();
    });
    it("previews without adding products and displays line problems", async () => {
        setup({ "POST /product-import/preview": () => Promise.resolve({ rows: [good, { ...good, line: 2, name: "Bad", sku: "", problem: "SKU is missing" }] }) });
        renderApp("/import", { modules: [importModule] });
        fill("Blue mug,MUG-1,12.50,5\nBad,,1,0");
        fireEvent.click(screen.getByRole("button", { name: "Check rows" }));
        expect(await screen.findByText("Ready to add")).toBeInTheDocument();
        expect(screen.getByText("Line 2: SKU is missing")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/product-import/preview", { text: "Blue mug,MUG-1,12.50,5\nBad,,1,0" });
        expect(request).not.toHaveBeenCalledWith("GET", "/products");
    });
    it("adds and reports server counts", async () => {
        setup({ "POST /product-import": () => Promise.resolve({ rows: [good], addedCount: 1, skippedCount: 1 }) });
        renderApp("/import", { modules: [importModule] }); fill("Blue mug,MUG-1,12.50,5");
        fireEvent.click(screen.getByRole("button", { name: "Add good rows" }));
        expect(await screen.findByText("Added 1, skipped 1")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/product-import", { text: "Blue mug,MUG-1,12.50,5" });
    });
    it("shows required error for empty check and retains typed rows after rejected add", async () => {
        setup({ "POST /product-import/preview": () => Promise.reject(new Error("text is required")), "POST /product-import": () => Promise.reject(new Error("Import failed")) });
        renderApp("/import", { modules: [importModule] });
        fireEvent.click(screen.getByRole("button", { name: "Check rows" }));
        expect(await screen.findByText("text is required")).toBeInTheDocument();
        fill("Blue mug,MUG-1,12.50,5"); fireEvent.click(screen.getByRole("button", { name: "Add good rows" }));
        expect(await screen.findByText("Import failed")).toBeInTheDocument();
        expect(screen.getByLabelText("Rows")).toHaveValue("Blue mug,MUG-1,12.50,5");
    });
});
