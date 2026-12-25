import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import suppliers from "../src/modules/suppliers/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

function enter(label, value) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function submit(name = "Kiln Works", email = "orders@kilnworks.example", phone = "555-0101") {
    enter("Supplier name", name);
    enter("Email", email);
    enter("Phone", phone);
    fireEvent.click(screen.getByRole("button", { name: "Add supplier" }));
}

describe("Suppliers module", () => {
    it("exports the Suppliers menu entry at order 30", () => {
        expect(suppliers.menu).toEqual({ label: "Suppliers", to: "/suppliers", order: 30 });
        expect(suppliers.routes[0].path).toBe("/suppliers");
    });

    it("shows an empty list and the add form", async () => {
        request.mockResolvedValueOnce([]);
        renderApp("/suppliers", { modules: [suppliers] });
        expect(await screen.findByRole("heading", { name: "Suppliers" })).toBeInTheDocument();
        expect(await screen.findByText("No suppliers yet")).toBeInTheDocument();
        for (const label of ["Supplier name", "Email", "Phone", "Find a supplier"]) {
            expect(screen.getByLabelText(label)).toBeInTheDocument();
        }
        expect(screen.getByRole("button", { name: "Add supplier" })).toBeInTheDocument();
    });

    it("adds a supplier and refreshes the list", async () => {
        const kiln = { id: 1, name: "Kiln Works", email: "orders@kilnworks.example", phone: "555-0101" };
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(kiln).mockResolvedValueOnce([kiln]);
        renderApp("/suppliers", { modules: [suppliers] });
        await screen.findByText("No suppliers yet");
        submit();
        expect(await screen.findByText("Kiln Works")).toBeInTheDocument();
        expect(request).toHaveBeenNthCalledWith(2, "POST", "/suppliers", {
            name: "Kiln Works", email: "orders@kilnworks.example", phone: "555-0101",
        });
        expect(request).toHaveBeenNthCalledWith(3, "GET", "/suppliers");
    });

    it("filters by name without case sensitivity and shows no-match feedback", async () => {
        const rows = [
            { id: 1, name: "Kiln Works", email: "orders@kilnworks.example", phone: "555-0101" },
            { id: 2, name: "Pine & Co.", email: "hello@pine.example", phone: "555-0102" },
        ];
        request.mockResolvedValueOnce(rows);
        renderApp("/suppliers", { modules: [suppliers] });
        await screen.findByText("Pine & Co.");
        enter("Find a supplier", "kIlN");
        expect(screen.getByText("Kiln Works")).toBeInTheDocument();
        expect(screen.queryByText("Pine & Co.")).not.toBeInTheDocument();
        enter("Find a supplier", "no matching supplier");
        expect(screen.getByText("No suppliers match")).toBeInTheDocument();
        expect(screen.queryByText("Kiln Works")).not.toBeInTheDocument();
    });

    it("shows duplicate and rejected create errors while retaining entered values", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("Supplier already exists"));
        renderApp("/suppliers", { modules: [suppliers] });
        await screen.findByText("No suppliers yet");
        submit();
        expect(await screen.findByRole("alert")).toHaveTextContent("Supplier already exists");
        expect(screen.getByLabelText("Supplier name")).toHaveValue("Kiln Works");
        expect(screen.getByLabelText("Email")).toHaveValue("orders@kilnworks.example");
        expect(screen.getByLabelText("Phone")).toHaveValue("555-0101");
    });

    it("shows list and create request failures", async () => {
        request.mockRejectedValueOnce(new Error("Could not load suppliers"));
        renderApp("/suppliers", { modules: [suppliers] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not load suppliers");
    });

    it("links supplier names to detail pages and edits supplier details", async () => {
        const clay = { id: 7, name: "Clay House", email: "team@clay.example", phone: "555-0101" };
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(clay).mockResolvedValueOnce([clay]).mockResolvedValueOnce(clay);
        renderApp("/suppliers", { modules: [suppliers] });
        await screen.findByText("No suppliers yet");
        submit("Clay House", clay.email, clay.phone);
        const link = await screen.findByRole("link", { name: "Clay House" });
        expect(link).toHaveAttribute("href", "/suppliers/7");
        fireEvent.click(link);
        expect(await screen.findByRole("heading", { name: "Clay House" })).toBeInTheDocument();
        expect(request).toHaveBeenLastCalledWith("GET", "/suppliers/7");
    });

    it("prefills fields, saves changes, and returns to the supplier list", async () => {
        const clay = { id: 7, name: "Clay House", email: "team@clay.example", phone: "555-0101" };
        request.mockResolvedValueOnce(clay).mockResolvedValueOnce({ ...clay, phone: "555 0199" }).mockResolvedValueOnce({ ...clay, phone: "555 0199" }).mockResolvedValueOnce([]);
        renderApp("/suppliers/7", { modules: [suppliers] });
        expect(await screen.findByRole("heading", { name: "Clay House" })).toBeInTheDocument();
        expect(screen.getByLabelText("Supplier name")).toHaveValue(clay.name);
        expect(screen.getByLabelText("Email")).toHaveValue(clay.email);
        expect(screen.getByLabelText("Phone")).toHaveValue(clay.phone);
        expect(screen.getByText(clay.email)).toBeInTheDocument();
        expect(screen.getByText(clay.phone)).toBeInTheDocument();
        expect(screen.getAllByText(clay.name).length).toBeGreaterThan(0);
        fireEvent.change(screen.getByLabelText("Phone"), { target: { value: "555 0199" } });
        expect(screen.getByText("555 0199")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByText("Saved")).toBeInTheDocument();
        expect(request).toHaveBeenNthCalledWith(2, "PATCH", "/suppliers/7", { name: clay.name, email: clay.email, phone: "555 0199" });
        fireEvent.click(screen.getByRole("button", { name: "Return to suppliers" }));
        expect(await screen.findByRole("heading", { name: "Suppliers" })).toBeInTheDocument();
    });

    it("shows validation and rejected save errors without losing entered values", async () => {
        const clay = { id: 7, name: "Clay House", email: "team@clay.example", phone: "555-0101" };
        request.mockReset().mockResolvedValueOnce(clay).mockRejectedValueOnce(new Error("name is required"));
        renderApp("/suppliers/7", { modules: [suppliers] });
        await screen.findByRole("heading", { name: "Clay House" });
        enter("Supplier name", "");
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("name is required");
        expect(screen.getByLabelText("Supplier name")).toHaveValue("");
    });

    it("handles rejected detail loads and saves", async () => {
        request.mockReset().mockRejectedValueOnce(new Error("Could not load supplier"));
        const view = renderApp("/suppliers/7", { modules: [suppliers] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not load supplier");
        view.unmount();

        const clay = { id: 7, name: "Clay House", email: "team@clay.example", phone: "555-0101" };
        request.mockReset().mockResolvedValueOnce(clay).mockRejectedValueOnce(new Error("Supplier already exists"));
        renderApp("/suppliers/7", { modules: [suppliers] });
        await screen.findByRole("heading", { name: "Clay House" });
        enter("Supplier name", "Kiln House");
        enter("Phone", "555 0144");
        fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Supplier already exists");
        expect(screen.getByLabelText("Supplier name")).toHaveValue("Kiln House");
        expect(screen.getByLabelText("Phone")).toHaveValue("555 0144");
        expect(screen.getByText("Kiln House")).toBeInTheDocument();
        expect(screen.getByText("555 0144")).toBeInTheDocument();
    });

    it("retains submitted values when a create request is rejected", async () => {
        request.mockReset().mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("Could not save supplier"));
        renderApp("/suppliers", { modules: [suppliers] });
        await screen.findByText("No suppliers yet");
        submit("Clay House", "team@clay.example", "555-0103");
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not save supplier");
        expect(screen.getByLabelText("Supplier name")).toHaveValue("Clay House");
        expect(screen.getByLabelText("Email")).toHaveValue("team@clay.example");
        expect(screen.getByLabelText("Phone")).toHaveValue("555-0103");
    });
});
