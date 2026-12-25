import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import requests from "../src/modules/requests/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
const entry = (id, item, count = 1, lastAskedOn = "2027-01-04") => ({ id, item, count, firstAskedOn: "2027-01-04", lastAskedOn });
const fill = (item, date = "2027-01-04") => {
    fireEvent.change(screen.getByLabelText("Item"), { target: { value: item } });
    fireEvent.change(screen.getByLabelText("Date asked"), { target: { value: date } });
};
async function loaded(items = []) {
    request.mockResolvedValueOnce(items);
    renderApp("/requests", { modules: [requests] });
    await screen.findByRole("heading", { name: "Wanted items" });
}

describe("Customer requests module", () => {
    it("opens from the menu and renders its empty page and form", async () => {
        expect(requests.menu).toEqual({ label: "Wanted items", to: "/requests", order: 140 });
        request.mockResolvedValueOnce([]);
        renderApp("/", { modules: [requests] });
        fireEvent.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Wanted items" }));
        expect(await screen.findByText("Nobody asked for anything yet")).toBeInTheDocument();
        expect(screen.getByLabelText("Item")).toBeInTheDocument();
        expect(screen.getByLabelText("Date asked")).toHaveAttribute("type", "date");
        expect(screen.getByRole("button", { name: "Add request" })).toBeInTheDocument();
    });

    it("adds repeat requests, shows counts and latest dates, and refreshes", async () => {
        await loaded();
        fill("Violet sundial");
        request.mockResolvedValueOnce(entry(1, "Violet sundial")).mockResolvedValueOnce([entry(1, "Violet sundial")]);
        fireEvent.click(screen.getByRole("button", { name: "Add request" }));
        expect(await screen.findByText((_, element) => element?.textContent === "Asked 1 timeLast on 2027-01-04")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/requests", { item: "Violet sundial", askedOn: "2027-01-04" });
        fill("Violet sundial", "2027-01-09");
        request.mockResolvedValueOnce(entry(1, "Violet sundial", 2, "2027-01-09")).mockResolvedValueOnce([entry(1, "Violet sundial", 2, "2027-01-09")]);
        fireEvent.click(screen.getByRole("button", { name: "Add request" }));
        expect(await screen.findByText((_, element) => element?.textContent === "Asked 2 timesLast on 2027-01-09")).toBeInTheDocument();
        expect(screen.getByText((_, element) => element?.textContent === "Asked 2 timesLast on 2027-01-09")).toBeInTheDocument();
    });

    it("shows the most-wanted request first", async () => {
        await loaded([entry(1, "Lower count", 1), entry(2, "Most wanted", 4)]);
        const rows = screen.getAllByRole("row");
        expect(within(rows[1]).getByText("Most wanted")).toBeInTheDocument();
        expect(within(rows[2]).getByText("Lower count")).toBeInTheDocument();
    });

    it("deletes a named request and refreshes the list", async () => {
        await loaded([entry(1, "Violet sundial")]);
        request.mockResolvedValueOnce(undefined).mockResolvedValueOnce([]);
        fireEvent.click(screen.getByRole("button", { name: "Delete Violet sundial" }));
        await waitFor(() => expect(screen.getByText("Nobody asked for anything yet")).toBeInTheDocument());
        expect(request).toHaveBeenCalledWith("DELETE", "/requests/1");
        expect(screen.queryByText("Violet sundial")).not.toBeInTheDocument();
    });

    it("shows API validation errors for an empty item", async () => {
        await loaded();
        fireEvent.change(screen.getByLabelText("Date asked"), { target: { value: "2027-01-04" } });
        request.mockRejectedValueOnce(new Error("item is required"));
        fireEvent.click(screen.getByRole("button", { name: "Add request" }));
        expect(await screen.findByText("item is required")).toBeInTheDocument();
        expect(screen.getByLabelText("Date asked")).toHaveValue("2027-01-04");
    });

    it("shows initial load errors", async () => {
        request.mockRejectedValueOnce(new Error("List unavailable"));
        renderApp("/requests", { modules: [requests] });
        expect(await screen.findByText("List unavailable")).toBeInTheDocument();
    });

    it("shows add errors and retains both entered values", async () => {
        await loaded();
        fill("Keep this item", "2027-01-09");
        request.mockRejectedValueOnce(new Error("Add unavailable"));
        fireEvent.click(screen.getByRole("button", { name: "Add request" }));
        expect(await screen.findByText("Add unavailable")).toBeInTheDocument();
        expect(screen.getByLabelText("Item")).toHaveValue("Keep this item");
        expect(screen.getByLabelText("Date asked")).toHaveValue("2027-01-09");
    });

    it("handles rejected delete requests", async () => {
        await loaded([entry(1, "Violet sundial")]);
        request.mockRejectedValueOnce(new Error("Delete unavailable"));
        fireEvent.click(screen.getByRole("button", { name: "Delete Violet sundial" }));
        expect(await screen.findByText("Delete unavailable")).toBeInTheDocument();
        expect(screen.getByText("Violet sundial")).toBeInTheDocument();
    });

    it("handles a failed refresh after a successful add", async () => {
        await loaded();
        fill("Refresh failure");
        request.mockResolvedValueOnce(entry(1, "Refresh failure")).mockRejectedValueOnce(new Error("Refresh unavailable"));
        fireEvent.click(screen.getByRole("button", { name: "Add request" }));
        expect(await screen.findByText("Refresh unavailable")).toBeInTheDocument();
    });

    it("handles a failed refresh after a successful delete", async () => {
        await loaded([entry(1, "Refresh failure")]);
        request.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("Refresh unavailable"));
        fireEvent.click(screen.getByRole("button", { name: "Delete Refresh failure" }));
        expect(await screen.findByText("Refresh unavailable")).toBeInTheDocument();
    });
});
