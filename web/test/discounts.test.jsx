import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import discounts from "../src/modules/discounts/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
const enter = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const code = { id: 1, code: "SPRING10", kind: "percent", value: 10, startsOn: null, endsOn: null };

async function open(rows = []) {
    cleanup();
    request.mockResolvedValueOnce(rows);
    renderApp("/discounts", { modules: [discounts] });
    await screen.findByRole("heading", { name: "Discounts" });
}

async function create(name, value, kind = "percent") {
    enter("New code", name);
    enter("Value", value);
    if (kind === "amount") fireEvent.click(screen.getByLabelText("Amount off"));
    fireEvent.click(screen.getByRole("button", { name: "Add code" }));
}

describe("Discounts module", () => {
    it("exports order 70 and navigates to its empty page", async () => {
        expect(discounts.menu).toEqual({ label: "Discounts", to: "/discounts", order: 70 });
        expect(discounts.routes[0].path).toBe("/discounts");
        request.mockResolvedValueOnce([]);
        renderApp("/", { modules: [discounts] });
        fireEvent.click(screen.getByRole("link", { name: "Discounts" }));
        expect(await screen.findByText("No discount codes yet")).toBeInTheDocument();
    });

    it("shows required fields, choices, and the percent default", async () => {
        await open();
        expect(screen.getByRole("heading", { name: "New code" })).toBeInTheDocument();
        for (const label of ["New code", "Value", "First day", "Last day"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add code" })).toBeInTheDocument();
        expect(screen.getByLabelText("Percent off")).toBeChecked();
        expect(screen.getByLabelText("Amount off")).toBeInTheDocument();
    });

    it("creates percent and amount codes, converting amounts to cents", async () => {
        await open();
        request.mockResolvedValueOnce(code).mockResolvedValueOnce([code]);
        await create("SPRING10", "10");
        expect(await screen.findByText("10% off")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/discounts", { code: "SPRING10", kind: "percent", value: 10 });
        request.mockResolvedValueOnce({}).mockResolvedValueOnce([{ id: 2, code: "FIVE", kind: "amount", value: 500 }]);
        await create("FIVE", "5.00", "amount");
        expect(await screen.findByText("5.00 off")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/discounts", { code: "FIVE", kind: "amount", value: 500 });
    });

    it("submits provided dates and omits blank dates", async () => {
        await open();
        enter("New code", "DATED"); enter("Value", "10");
        enter("First day", "2026-01-02"); enter("Last day", "2026-01-03");
        request.mockResolvedValueOnce({}).mockResolvedValueOnce([]);
        fireEvent.click(screen.getByRole("button", { name: "Add code" }));
        expect(request).toHaveBeenCalledWith("POST", "/discounts", { code: "DATED", kind: "percent", value: 10, startsOn: "2026-01-02", endsOn: "2026-01-03" });
        await waitFor(() => expect(request).toHaveBeenLastCalledWith("GET", "/discounts"));
        enter("New code", "UNDATED"); enter("Value", "10");
        request.mockResolvedValueOnce({}).mockResolvedValueOnce([]);
        fireEvent.click(screen.getByRole("button", { name: "Add code" }));
        expect(request).toHaveBeenCalledWith("POST", "/discounts", { code: "UNDATED", kind: "percent", value: 10 });
    });

    it("shows API validation errors and retains values after rejected creates", async () => {
        await open();
        request.mockRejectedValueOnce(new Error("code is required"));
        enter("Value", "10"); fireEvent.click(screen.getByRole("button", { name: "Add code" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("code is required");
        request.mockRejectedValueOnce(new Error("Code already exists"));
        await create("SPRING10", "10");
        expect(await screen.findByText("Code already exists")).toBeInTheDocument();
        expect(screen.getByLabelText("New code")).toHaveValue("SPRING10");
        expect(screen.getByLabelText("Value")).toHaveValue("10");
    });

    it("deletes a code and reports rejected deletes", async () => {
        await open([code]);
        request.mockResolvedValueOnce(undefined).mockResolvedValueOnce([]);
        fireEvent.click(screen.getByRole("button", { name: "Delete SPRING10" }));
        expect(await screen.findByText("No discount codes yet")).toBeInTheDocument();
        await open([code]);
        request.mockRejectedValueOnce(new Error("Delete unavailable"));
        fireEvent.click(screen.getByRole("button", { name: "Delete SPRING10" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Delete unavailable");
    });

    it("displays rejected list requests", async () => {
        request.mockRejectedValueOnce(new Error("Discounts unavailable"));
        renderApp("/discounts", { modules: [discounts] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Discounts unavailable");
    });
});
