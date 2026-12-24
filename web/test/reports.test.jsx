import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import Reports, { ReportsPage } from "../src/modules/reports/index.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
import { request } from "../src/api.js";

function renderReports() {
    return render(<ReportsPage />);
}

function enterDates(from = "2025-06-02", to = "2025-06-03") {
    fireEvent.change(screen.getByLabelText("From"), { target: { value: from } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: to } });
    fireEvent.click(screen.getByRole("button", { name: "Show report" }));
}

describe("Reports", () => {
    it("has the ordered menu entry and date controls", () => {
        expect(Reports.menu).toMatchObject({ label: "Reports", to: "/reports", order: 110 });
        renderReports();
        expect(screen.getByRole("heading", { name: "Reports" })).toBeTruthy();
        expect(screen.getByLabelText("From")).toBeTruthy();
        expect(screen.getByLabelText("To")).toBeTruthy();
        expect(screen.getByRole("button", { name: "Show report" })).toBeTruthy();
    });

    it("shows products and each daily result", async () => {
        request.mockResolvedValueOnce([{ productId: 1, name: "Widget", quantity: 3, totalCents: 3750 }])
            .mockResolvedValueOnce([{ date: "2025-06-02", totalCents: 3750 }, { date: "2025-06-03", totalCents: 0 }]);
        renderReports();
        enterDates();
        expect(await screen.findByText("Widget")).toBeTruthy();
        expect(screen.getByText("3 sold")).toBeTruthy();
        expect(screen.getByText("37.50")).toBeTruthy();
        const chart = screen.getByRole("list", { name: "Takings per day" });
        expect(within(chart).getAllByRole("listitem")).toHaveLength(2);
        expect(within(chart).getByText("2025-06-02")).toBeTruthy();
        expect(within(chart).getByText("2025-06-03")).toBeTruthy();
    });

    it("shows the no-sales message", async () => {
        request.mockResolvedValueOnce([]).mockResolvedValueOnce([{ date: "2025-06-05", totalCents: 0 }]);
        renderReports();
        enterDates("2025-06-05", "2025-06-05");
        expect(await screen.findByText("No sales in these dates")).toBeTruthy();
    });

    it("requires from", async () => {
        renderReports();
        fireEvent.click(screen.getByRole("button", { name: "Show report" }));
        expect(await screen.findByText("from is required")).toBeTruthy();
    });

    it.each(["/reports/products", "/reports/days"])("shows a rejected request and retains dates for %s", async (path) => {
        request.mockImplementation((method, endpoint) => endpoint.startsWith(path) ? Promise.reject(new Error("Choose at most 92 days")) : Promise.resolve([]));
        renderReports();
        enterDates("2025-01-01", "2025-04-05");
        expect(await screen.findByText("Choose at most 92 days")).toBeTruthy();
        expect(screen.getByLabelText("From").value).toBe("2025-01-01");
        expect(screen.getByLabelText("To").value).toBe("2025-04-05");
    });
});
