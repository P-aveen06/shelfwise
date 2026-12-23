import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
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

    it("opens matching customer details from customer links", async () => {
        const customersList = [
            { id: 11, name: "Nora Bellamy", phone: "555-0281", email: "nora.bellamy@example.test" },
            { id: 12, name: "Caleb Finch", phone: "555-0282", email: "caleb.finch@example.test" },
        ];
        request.mockResolvedValueOnce(customersList).mockResolvedValueOnce(customersList[0]).mockResolvedValueOnce([]);
        renderApp("/customers", { modules: [customers] });
        fireEvent.click(await screen.findByRole("link", { name: "Nora Bellamy" }));
        expect(await screen.findByRole("heading", { name: "Nora Bellamy" })).toBeInTheDocument();
        expect(await screen.findByText("555-0281")).toBeInTheDocument();
        expect(await screen.findByText("nora.bellamy@example.test")).toBeInTheDocument();
    });

    it("shows customer notes form, empty state, and rejected detail or notes loads", async () => {
        request.mockResolvedValueOnce({ id: 4, name: "Samira Lowell", phone: "555-0283", email: "" })
            .mockResolvedValueOnce([]);
        renderApp("/customers/4", { modules: [customers] });
        expect(await screen.findByRole("heading", { name: "Samira Lowell" })).toBeInTheDocument();
        expect(await screen.findByText("No notes yet")).toBeInTheDocument();
        expect(screen.getByLabelText("Note date")).toBeInTheDocument();
        expect(screen.getByLabelText("Note text")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add note" })).toBeInTheDocument();

        cleanup();
        request.mockReset().mockRejectedValueOnce(new Error("Could not load customer")).mockRejectedValueOnce(new Error("Could not load notes"));
        renderApp("/customers/4", { modules: [customers] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not load customer");

        cleanup();
        request.mockReset().mockResolvedValueOnce({ id: 4, name: "Samira Lowell", phone: "555-0283", email: "" })
            .mockRejectedValueOnce(new Error("Could not load notes"));
        renderApp("/customers/4", { modules: [customers] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not load notes");
    });

    it("adds dated notes, sorts by descending date, and deletes individual notes", async () => {
        const customer = { id: 5, name: "Dara Keene", phone: "555-0284", email: "" };
        const earlier = { id: 1, date: "2027-01-03", text: "Earlier note" };
        const newer = { id: 2, date: "2027-01-04", text: "Likes blue glaze" };
        request.mockResolvedValueOnce(customer).mockResolvedValueOnce([])
            .mockResolvedValueOnce(earlier).mockResolvedValueOnce([earlier])
            .mockResolvedValueOnce(newer).mockResolvedValueOnce([earlier, newer]);
        renderApp("/customers/5", { modules: [customers] });
        await screen.findByRole("heading", { name: "Dara Keene" });
        enter("Note date", "2027-01-03");
        enter("Note text", "Earlier note");
        fireEvent.click(screen.getByRole("button", { name: "Add note" }));
        expect(await screen.findByRole("row", { name: "2027-01-03 Earlier note" })).toBeInTheDocument();
        enter("Note date", "2027-01-04");
        enter("Note text", "Likes blue glaze");
        fireEvent.click(screen.getByRole("button", { name: "Add note" }));
        const latestRow = await screen.findByRole("row", { name: "2027-01-04 Likes blue glaze" });
        const earlierRow = screen.getByRole("row", { name: "2027-01-03 Earlier note" });
        expect(latestRow).toBeInTheDocument();
        expect(earlierRow).toBeInTheDocument();
        expect(latestRow.cells[0]).toHaveTextContent("2027-01-04 Likes blue glaze");
        expect(earlierRow.cells[0]).toHaveTextContent("2027-01-03 Earlier note");
        expect(latestRow.parentElement).toHaveTextContent("2027-01-04 Likes blue glaze 2027-01-03 Earlier note");
        expect(latestRow.compareDocumentPosition(earlierRow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        const latestSavedButton = screen.getByRole("button", { name: "Delete note 2027-01-04" });
        const earlierSavedButton = screen.getByRole("button", { name: "Delete note 2027-01-03" });
        expect(latestSavedButton.compareDocumentPosition(earlierSavedButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
        expect(request).toHaveBeenCalledWith("POST", "/customers/5/notes", { date: "2027-01-04", text: "Likes blue glaze" });

        request.mockResolvedValueOnce(undefined).mockResolvedValueOnce([earlier]);
        fireEvent.click(screen.getByRole("button", { name: "Delete note 2027-01-04" }));
        expect(await screen.findByRole("row", { name: "2027-01-03 Earlier note" })).toBeInTheDocument();
        await waitFor(() => expect(screen.queryByRole("row", { name: "2027-01-04 Likes blue glaze" })).not.toBeInTheDocument());
        request.mockResolvedValueOnce(undefined).mockResolvedValueOnce([]);
        fireEvent.click(screen.getByRole("button", { name: "Delete note 2027-01-03" }));
        expect(await screen.findByText("No notes yet")).toBeInTheDocument();
    });

    it("shows note validation and keeps values after a rejected save", async () => {
        const customer = { id: 6, name: "Avery Quinn", phone: "555-0286", email: "" };
        request.mockResolvedValueOnce(customer).mockResolvedValueOnce([]).mockRejectedValueOnce(new Error("text is required"));
        renderApp("/customers/6", { modules: [customers] });
        await screen.findByRole("heading", { name: "Avery Quinn" });
        enter("Note date", "2027-01-04");
        fireEvent.click(screen.getByRole("button", { name: "Add note" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("text is required");
        expect(request).toHaveBeenCalledWith("POST", "/customers/6/notes", { date: "2027-01-04", text: "" });
        enter("Note text", "Keep this note");
        request.mockRejectedValueOnce(new Error("Could not save note"));
        fireEvent.click(screen.getByRole("button", { name: "Add note" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not save note");
        expect(screen.getByLabelText("Note date")).toHaveValue("2027-01-04");
        expect(screen.getByLabelText("Note text")).toHaveValue("Keep this note");
    });

    it("shows a rejected deletion and keeps the note visible", async () => {
        const note = { id: 7, date: "2027-01-03", text: "Visible note" };
        request.mockResolvedValueOnce({ id: 7, name: "Customer", phone: "555-0100", email: "" })
            .mockResolvedValueOnce([note]).mockRejectedValueOnce(new Error("Could not delete note"));
        renderApp("/customers/7", { modules: [customers] });
        expect(await screen.findByRole("row", { name: /2027-01-03\s+Visible note/ })).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Delete note 2027-01-03" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Could not delete note");
        expect(screen.getByRole("row", { name: /2027-01-03\s+Visible note/ })).toBeInTheDocument();
    });
});
