import { fireEvent, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import categories from "../src/modules/categories/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

beforeEach(() => request.mockReset());

function enter(label, value) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function submit(name) {
    enter("Category name", name);
    fireEvent.click(screen.getByRole("button", { name: "Add category" }));
}

describe("Categories module", () => {
    it("opens from the menu and shows the empty page", async () => {
        expect(categories.menu).toEqual({ label: "Categories", to: "/categories", order: 12 });
        expect(categories.routes[0].path).toBe("/categories");
        request.mockResolvedValueOnce([]);
        renderApp("/", { modules: [categories] });
        fireEvent.click(screen.getByRole("link", { name: "Categories" }));
        expect(await screen.findByRole("heading", { name: "Categories" })).toBeInTheDocument();
        expect(screen.getByText("No categories yet")).toBeInTheDocument();
        expect(screen.getByText("Add the first group with the form below. Then choose it on a product's page.")).toBeInTheDocument();
        expect(screen.getByLabelText("Category name")).toBeInTheDocument();
    });

    it("adds and reloads categories", async () => {
        const drinks = { id: 4, name: "Drinks", productCount: 0 };
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(undefined).mockResolvedValueOnce([drinks]).mockResolvedValueOnce(undefined).mockResolvedValueOnce([drinks]).mockResolvedValueOnce(undefined).mockResolvedValueOnce([drinks]);
        renderApp("/categories", { modules: [categories] });
        await screen.findByText("No categories yet");
        submit("Drinks");
        expect(await screen.findByText("0 products")).toBeInTheDocument();
        for (const header of ["Category", "Products", "Change"]) expect(screen.getByRole("columnheader", { name: header })).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "Drinks" })).toHaveAttribute("href", "/products?category=4");
        fireEvent.click(screen.getByRole("button", { name: "Rename Drinks" }));
        expect(screen.getByLabelText("New name for Drinks")).toHaveValue("Drinks");
        await screen.findByLabelText("New name for Drinks");
        enter("New name for Drinks", "Canceled");
        fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
        expect(screen.getByRole("link", { name: "Drinks" })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Rename Drinks" }));
        enter("New name for Drinks", "Hot drinks");
        fireEvent.click(screen.getByRole("button", { name: "Save name" }));
        expect(request).toHaveBeenCalledWith("PATCH", "/categories/4", { name: "Hot drinks" });
    });

    it("renames and deletes a category", async () => {
        const drinks = { id: 1, name: "Drinks", productCount: 1 };
        const hot = { ...drinks, name: "Hot drinks" };
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(undefined).mockResolvedValueOnce([drinks])
            .mockResolvedValueOnce(hot).mockResolvedValueOnce([hot]).mockResolvedValueOnce(undefined).mockResolvedValueOnce([]);
        renderApp("/categories", { modules: [categories] });
        await screen.findByText("No categories yet");
        submit("Drinks");
        fireEvent.click(await screen.findByRole("button", { name: "Rename Drinks" }));
        enter("New name for Drinks", "Hot drinks");
        fireEvent.click(screen.getByRole("button", { name: "Save name" }));
        fireEvent.click(await screen.findByRole("button", { name: "Delete Hot drinks" }));
        expect(await screen.findByText("No categories yet")).toBeInTheDocument();
    });

    it("shows duplicate and action failure feedback", async () => {
        const drinks = { id: 2, name: "Drinks", productCount: 0 };
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(undefined).mockResolvedValueOnce([drinks]).mockRejectedValueOnce(new Error("Category already exists"));
        renderApp("/categories", { modules: [categories] });
        await screen.findByText("No categories yet");
        submit("Drinks");
        await screen.findByRole("button", { name: "Delete Drinks" });
        submit("Drinks");
        expect(await screen.findByRole("alert")).toHaveTextContent("Category already exists");
        request.mockRejectedValueOnce(new Error("Could not delete category"));
        fireEvent.click(screen.getByRole("button", { name: "Delete Drinks" }));
        expect(await screen.findByText("Could not delete category")).toBeInTheDocument();
    });

    it("renders plural and singular counts, row actions and danger button", async () => {
        request.mockResolvedValueOnce([
            { id: 1, name: "Zero", productCount: 0 },
            { id: 2, name: "One", productCount: 1 },
            { id: 3, name: "Many", productCount: 3 },
        ]);
        renderApp("/categories", { modules: [categories] });
        expect(await screen.findByText("0 products")).toBeInTheDocument();
        expect(screen.getByText("1 product")).toBeInTheDocument();
        expect(screen.getByText("3 products")).toBeInTheDocument();
        expect(screen.getByRole("link", { name: "One" })).toHaveAttribute("href", "/products?category=2");
        const deleteButton = screen.getByRole("button", { name: "Delete One" });
        expect(deleteButton).toHaveClass("danger");
        expect(deleteButton.parentElement).toHaveClass("row-actions");
    });

    it("shows a load error Notice", async () => {
        request.mockRejectedValueOnce(new Error("Could not load categories"));
        renderApp("/categories", { modules: [categories] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not load categories");
    });
});
