import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import customers from "../src/modules/customers/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

function enter(label, value) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

function submit(name = "Meera Iyer", phone = "555 0102", email = "meera@example.test") {
    enter("Customer name", name);
    enter("Phone", phone);
    enter("Email", email);
    fireEvent.click(screen.getByRole("button", { name: "Add customer" }));
}

describe("Customers module", () => {
    it("exports the Customers menu entry at order 60 and opens the route from home", async () => {
        expect(customers.menu).toEqual({ label: "Customers", to: "/customers", order: 60 });
        expect(customers.routes[0].path).toBe("/customers");
        request.mockResolvedValueOnce([]);
        renderApp("/", { modules: [customers] });
        fireEvent.click(screen.getByRole("link", { name: "Customers" }));
        expect(await screen.findByRole("heading", { name: "Customers" })).toBeInTheDocument();
        expect(await screen.findByText("No customers yet")).toBeInTheDocument();
    });

    it("shows the empty list, required fields, and add button", async () => {
        request.mockResolvedValueOnce([]);
        renderApp("/customers", { modules: [customers] });
        expect(await screen.findByText("No customers yet")).toBeInTheDocument();
        for (const label of ["Customer name", "Phone", "Email", "Find a customer"]) {
            expect(screen.getByLabelText(label)).toBeInTheDocument();
        }
        expect(screen.getByRole("button", { name: "Add customer" })).toBeInTheDocument();
    });

    it("adds a customer and refreshes the list", async () => {
        const row = { id: 1, name: "Meera Iyer", phone: "555 0102", email: "meera@example.test" };
        request.mockResolvedValueOnce([]).mockResolvedValueOnce(row).mockResolvedValueOnce([row]);
        renderApp("/customers", { modules: [customers] });
        await screen.findByText("No customers yet");
        submit();
        expect(await screen.findByText("Meera Iyer")).toBeInTheDocument();
        expect(request).toHaveBeenNthCalledWith(2, "POST", "/customers", {
            name: row.name, phone: row.phone, email: row.email,
        });
        expect(request).toHaveBeenNthCalledWith(3, "GET", "/customers");
    });

    it("filters customers by name and phone and shows no-match feedback", async () => {
        const rows = [
            { id: 1, name: "Tara Shah", phone: "555 0134", email: "tara@example.test" },
            { id: 2, name: "Ishan Mehta", phone: "555 0194", email: "ishan@example.test" },
        ];
        request.mockResolvedValueOnce(rows);
        renderApp("/customers", { modules: [customers] });
        await screen.findByText("Tara Shah");
        enter("Find a customer", "tara");
        expect(screen.getByText("Tara Shah")).toBeInTheDocument();
        expect(screen.queryByText("Ishan Mehta")).not.toBeInTheDocument();
        enter("Find a customer", "555 0194");
        expect(screen.getByText("Ishan Mehta")).toBeInTheDocument();
        expect(screen.queryByText("Tara Shah")).not.toBeInTheDocument();
        enter("Find a customer", "matches nobody");
        expect(screen.getByText("No customers match")).toBeInTheDocument();
    });

    it("shows empty-phone API error and retains the entered name", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("phone is required"));
        renderApp("/customers", { modules: [customers] });
        await screen.findByText("No customers yet");
        submit("Asha Iyer", "", "");
        expect(await screen.findByRole("alert")).toHaveTextContent("phone is required");
        expect(screen.getByLabelText("Customer name")).toHaveValue("Asha Iyer");
    });

    it("shows rejected list and create request errors", async () => {
        request.mockRejectedValueOnce(new Error("Could not load customers"));
        renderApp("/customers", { modules: [customers] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not load customers");
    });

    it("preserves entered values after a rejected create request", async () => {
        request.mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("Could not save customer"));
        renderApp("/customers", { modules: [customers] });
        await screen.findByText("No customers yet");
        submit("Asha Iyer", "555 0108", "asha@example.test");
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not save customer");
        expect(screen.getByLabelText("Customer name")).toHaveValue("Asha Iyer");
        expect(screen.getByLabelText("Phone")).toHaveValue("555 0108");
        expect(screen.getByLabelText("Email")).toHaveValue("asha@example.test");
    });
});
