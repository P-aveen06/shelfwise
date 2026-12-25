import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import cashDrawer from "../src/modules/cash-drawer/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));

function fill(label, value) { fireEvent.change(screen.getByLabelText(label), { target: { value } }); }
async function open(rows = []) {
    request.mockResolvedValueOnce(rows);
    renderApp("/cash-drawer", { modules: [cashDrawer] });
    await screen.findByRole("heading", { name: "Cash drawer" });
}

const values = { date: "2027-01-04", openingCash: "100.00", cashSales: "250.00", countedCash: "349.00" };
function enterValues(input = values) {
    fill("Count date", input.date);
    fill("Opening cash", input.openingCash);
    fill("Cash sales", input.cashSales);
    fill("Counted cash", input.countedCash);
}

 describe("Cash drawer module", () => {
    it("exports menu order 130 and navigates to the empty page", async () => {
        expect(cashDrawer.menu).toEqual({ label: "Cash drawer", to: "/cash-drawer", order: 130 });
        expect(cashDrawer.routes[0].path).toBe("/cash-drawer");
        request.mockResolvedValueOnce([]);
        renderApp("/", { modules: [cashDrawer] });
        fireEvent.click(screen.getByRole("link", { name: "Cash drawer" }));
        expect(await screen.findByText("No counts yet")).toBeInTheDocument();
    });

    it("renders all count fields and save button", async () => {
        await open();
        for (const label of ["Count date", "Opening cash", "Cash sales", "Counted cash"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Save count" })).toBeInTheDocument();
    });

    it("saves missing, over, and exact counts and refreshes the list", async () => {
        await open();
        const missing = { date: values.date, openingCents: 10000, cashSalesCents: 25000, countedCents: 34900, differenceCents: -100 };
        request.mockResolvedValueOnce(missing).mockResolvedValueOnce([missing]);
        enterValues();
        fireEvent.click(screen.getByRole("button", { name: "Save count" }));
        expect(await screen.findByText("Missing 1.00")).toBeInTheDocument();
        expect(screen.getByText(values.date)).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("PUT", "/cash-counts/2027-01-04", { openingCents: 10000, cashSalesCents: 25000, countedCents: 34900 });
        await waitFor(() => expect(request).toHaveBeenLastCalledWith("GET", "/cash-counts"));

        const over = { ...missing, date: "2027-01-05", countedCents: 35200, differenceCents: 200 };
        request.mockResolvedValueOnce(over).mockResolvedValueOnce([over]);
        enterValues({ date: over.date, openingCash: "100.00", cashSales: "250.00", countedCash: "352.00" });
        fireEvent.click(screen.getByRole("button", { name: "Save count" }));
        expect(await screen.findByText("Over by 2.00")).toBeInTheDocument();
        expect(screen.getByText("352.00")).toBeInTheDocument();

        const exact = { ...missing, date: "2027-01-06", countedCents: 35000, differenceCents: 0 };
        request.mockResolvedValueOnce(exact).mockResolvedValueOnce([exact]);
        enterValues({ date: exact.date, openingCash: "100.00", cashSales: "250.00", countedCash: "350.00" });
        fireEvent.click(screen.getByRole("button", { name: "Save count" }));
        expect(await screen.findAllByText("Exact")).not.toHaveLength(0);
    });

    it("shows rejected save errors and retains every entered value", async () => {
        await open();
        request.mockRejectedValueOnce(new Error("countedCents must be at least 0"));
        enterValues({ ...values, countedCash: "-1.00" });
        fireEvent.click(screen.getByRole("button", { name: "Save count" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("countedCents must be at least 0");
        expect(screen.getByLabelText("Count date")).toHaveValue(values.date);
        expect(screen.getByLabelText("Opening cash")).toHaveValue(values.openingCash);
        expect(screen.getByLabelText("Cash sales")).toHaveValue(values.cashSales);
        expect(screen.getByLabelText("Counted cash")).toHaveValue("-1.00");
    });

    it("shows rejected load and delete errors", async () => {
        request.mockRejectedValueOnce(new Error("Counts unavailable"));
        renderApp("/cash-drawer", { modules: [cashDrawer] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Counts unavailable");

        const row = { date: "2027-01-04", openingCents: 10000, cashSalesCents: 25000, countedCents: 34900, differenceCents: -100 };
        request.mockReset().mockResolvedValueOnce([row]);
        renderApp("/cash-drawer", { modules: [cashDrawer] });
        expect(await screen.findByText("Missing 1.00")).toBeInTheDocument();
        request.mockResolvedValueOnce(undefined).mockResolvedValueOnce([]);
        fireEvent.click(screen.getByRole("button", { name: "Delete count 2027-01-04" }));
        await waitFor(() => expect(request).toHaveBeenCalledWith("DELETE", "/cash-counts/2027-01-04"));
        await waitFor(() => expect(request).toHaveBeenLastCalledWith("GET", "/cash-counts"));

        request.mockReset().mockResolvedValueOnce([row]);
        renderApp("/cash-drawer", { modules: [cashDrawer] });
        expect(await screen.findByText("Missing 1.00")).toBeInTheDocument();
        request.mockRejectedValueOnce(new Error("Delete unavailable"));
        fireEvent.click(screen.getByRole("button", { name: "Delete count 2027-01-04" }));
        expect(await screen.findByText("Delete unavailable")).toBeInTheDocument();
    });
});
