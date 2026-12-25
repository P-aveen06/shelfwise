import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import expenses from "../src/modules/expenses/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
const enter = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const firstExpense = { id: 1, spentOn: "2027-01-05", amountCents: 90000, note: "January", category: "rent" };

async function open(rows = []) {
    request.mockResolvedValueOnce(rows);
    renderApp("/expenses", { modules: [expenses] });
    await screen.findByRole("heading", { name: "Expenses" });
}

function fill(date, amount, note) {
    enter("Date", date);
    enter("Amount", amount);
    enter("Note", note);
}

async function add(date, amount, note) {
    fill(date, amount, note);
    fireEvent.click(screen.getByRole("button", { name: "Add expense" }));
}

describe("Expenses module", () => {
    it("exports menu order 80 and navigates to the empty page", async () => {
        expect(expenses.menu).toEqual({ label: "Expenses", to: "/expenses", order: 80 });
        expect(expenses.routes[0].path).toBe("/expenses");
        request.mockResolvedValueOnce([]);
        renderApp("/", { modules: [expenses] });
        fireEvent.click(screen.getByRole("link", { name: "Expenses" }));
        expect(await screen.findByText("No expenses yet")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Expenses" })).toBeInTheDocument();
    });

    it("renders expense fields, all categories, and selects Rent", async () => {
        await open();
        for (const label of ["Date", "Amount", "Note"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        for (const category of ["Rent", "Wages", "Supplies", "Marketing", "Other"]) expect(screen.getByLabelText(category)).toBeInTheDocument();
        expect(screen.getByLabelText("Rent")).toBeChecked();
        expect(screen.getByRole("button", { name: "Add expense" })).toBeInTheDocument();
    });

    it("creates an expense in cents, formats it, and refreshes the list", async () => {
        await open();
        request.mockResolvedValueOnce(firstExpense).mockResolvedValueOnce([firstExpense]);
        await add("2027-01-05", "900.00", "January");
        expect(await screen.findByText("900.00")).toBeInTheDocument();
        expect(screen.getByText("2027-01-05")).toBeInTheDocument();
        expect(screen.getByText("January")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/expenses", { spentOn: "2027-01-05", amountCents: 90000, note: "January", category: "rent" });
        await waitFor(() => expect(request).toHaveBeenLastCalledWith("GET", "/expenses"));
    });

    it("shows month total and category totals in descending order", async () => {
        await open();
        enter("Month", "2027-01");
        request.mockResolvedValueOnce({ month: "2027-01", totalCents: 94000, categories: [
            { category: "rent", totalCents: 90000 },
            { category: "supplies", totalCents: 4000 },
        ] });
        fireEvent.click(screen.getByRole("button", { name: "Show month" }));
        expect(await screen.findByText("Total for 2027-01: 940.00")).toBeInTheDocument();
        const categoryText = screen.getByText("Rent: 900.00 Supplies: 40.00");
        expect(categoryText).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("GET", "/expenses/months/2027-01");
    });

    it("shows empty month and month request errors while retaining the entered month", async () => {
        await open();
        enter("Month", "2027-02");
        request.mockResolvedValueOnce({ month: "2027-02", totalCents: 0, categories: [] });
        fireEvent.click(screen.getByRole("button", { name: "Show month" }));
        expect(await screen.findByText("No expenses in 2027-02")).toBeInTheDocument();
        expect(screen.queryByText("month must look like 2027-01")).not.toBeInTheDocument();

        enter("Month", "2027-13");
        request.mockRejectedValueOnce(new Error("month must look like 2027-01"));
        fireEvent.click(screen.getByRole("button", { name: "Show month" }));
        expect(await screen.findByText("month must look like 2027-01")).toBeInTheDocument();
        expect(screen.getByLabelText("Month")).toHaveValue("2027-13");

        enter("Month", "2027-03");
        request.mockRejectedValueOnce(new Error("Month unavailable"));
        fireEvent.click(screen.getByRole("button", { name: "Show month" }));
        expect(await screen.findByText("Month unavailable")).toBeInTheDocument();
        expect(screen.getByLabelText("Month")).toHaveValue("2027-03");
    });

    it("deletes only the selected expense and refreshes", async () => {
        const second = { ...firstExpense, id: 2, spentOn: "2027-01-06", amountCents: 2000, note: "Second expense" };
        await open([firstExpense, second]);
        request.mockResolvedValueOnce(undefined).mockResolvedValueOnce([second]);
        fireEvent.click(screen.getByRole("button", { name: "Delete expense 1" }));
        expect(await screen.findByText("Second expense")).toBeInTheDocument();
        expect(screen.getAllByText("2027-01-05")).toHaveLength(1);
        expect(screen.getByText("2027-01-06")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Delete expense 2" })).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("DELETE", "/expenses/1");
    });

    it("shows create errors and retains the entered form values", async () => {
        await open();
        request.mockRejectedValueOnce(new Error("amountCents must be at least 1"));
        await add("2027-01-05", "0", "Invalid amount");
        expect(await screen.findByRole("alert")).toHaveTextContent("amountCents must be at least 1");
        expect(screen.getByLabelText("Date")).toHaveValue("2027-01-05");
        expect(screen.getByLabelText("Amount")).toHaveValue("0");
        expect(screen.getByLabelText("Note")).toHaveValue("Invalid amount");
        expect(screen.getByLabelText("Rent")).toBeChecked();
    });

    it("shows list and delete API errors without removing the expense", async () => {
        request.mockRejectedValueOnce(new Error("Expenses unavailable"));
        renderApp("/expenses", { modules: [expenses] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Expenses unavailable");

        request.mockReset().mockResolvedValueOnce([firstExpense]).mockRejectedValueOnce(new Error("Delete unavailable"));
        renderApp("/expenses", { modules: [expenses] });
        expect(await screen.findByText("January")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Delete expense 1" }));
        expect(await screen.findByText("Delete unavailable")).toBeInTheDocument();
        expect(screen.getByText("January")).toBeInTheDocument();
    });
});
