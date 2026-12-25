import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import deliveries from "../src/modules/deliveries/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
const enter = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const row = (sender, expectedOn, boxes, arrivedOn = null, id = 1) => ({ id, sender, expectedOn, boxes, arrivedOn });

async function loaded(items = []) {
    request.mockResolvedValueOnce(items);
    renderApp("/deliveries", { modules: [deliveries] });
    await screen.findByRole("heading", { name: "Deliveries" });
}

describe("Deliveries module", () => {
    it("exports its order and route and opens from the sorted navigation", async () => {
        expect(deliveries.menu).toEqual({ label: "Deliveries", to: "/deliveries", order: 90 });
        expect(deliveries.routes[0].path).toBe("/deliveries");
        const earlier = { menu: { label: "Earlier", to: "/earlier", order: 10 }, routes: [{ path: "/earlier", element: <h2>Earlier</h2> }] };
        request.mockResolvedValueOnce([]);
        renderApp("/", { modules: [deliveries, earlier] });
        const nav = within(screen.getByRole("navigation", { name: "Main" }));
        expect(nav.getAllByRole("link").map((link) => link.textContent)).toEqual(["Earlier", "Deliveries"]);
        fireEvent.click(nav.getByRole("link", { name: "Deliveries" }));
        expect(await screen.findByText("No deliveries planned")).toBeInTheDocument();
    });

    it("renders delivery details in expected-date order", async () => {
        await loaded([row("Later", "2027-01-14", 2, null, 2), row("Earlier", "2027-01-12", 3)]);
        const rows = screen.getAllByRole("row");
        expect(within(rows[1]).getByText("Earlier")).toBeInTheDocument();
        expect(within(rows[2]).getByText("Later")).toBeInTheDocument();
    });

    it("creates a delivery, reloads it and retains values after create rejection", async () => {
        await loaded();
        enter("Sender", "Kiln Works"); enter("Expected date", "2027-01-12"); enter("Boxes", "3");
        request.mockRejectedValueOnce(new Error("sender is required"));
        fireEvent.click(screen.getByRole("button", { name: "Add delivery" }));
        expect(await screen.findByText("sender is required")).toBeInTheDocument();
        expect(screen.getByLabelText("Sender")).toHaveValue("Kiln Works");
        request.mockResolvedValueOnce(row("Kiln Works", "2027-01-12", 3)).mockResolvedValueOnce([row("Kiln Works", "2027-01-12", 3)]);
        fireEvent.click(screen.getByRole("button", { name: "Add delivery" }));
        expect(await screen.findByText("3 boxes")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/deliveries", { sender: "Kiln Works", expectedOn: "2027-01-12", boxes: 3 });
    });

    it("reports list failures", async () => {
        request.mockRejectedValueOnce(new Error("List unavailable"));
        renderApp("/deliveries", { modules: [deliveries] });
        expect(await screen.findByText("List unavailable")).toBeInTheDocument();
    });

    it("marks one of several open deliveries arrived and reports arrival failures", async () => {
        await loaded([row("Kiln Works", "2027-01-12", 3), row("Cedar Mill", "2027-01-14", 2, null, 2)]);
        enter("Arrival date", "2027-01-13");
        request.mockResolvedValueOnce({ arrivedOn: "2027-01-13" }).mockResolvedValueOnce([row("Kiln Works", "2027-01-12", 3, "2027-01-13"), row("Cedar Mill", "2027-01-14", 2, null, 2)]);
        fireEvent.click(screen.getByRole("button", { name: "Mark Kiln Works arrived" }));
        expect(await screen.findByText("Arrived 2027-01-13")).toBeInTheDocument();
        expect(screen.queryByRole("button", { name: "Mark Kiln Works arrived" })).not.toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Mark Cedar Mill arrived" })).toBeInTheDocument();
        request.mockRejectedValueOnce(new Error("Arrival unavailable"));
        fireEvent.click(screen.getByRole("button", { name: "Mark Cedar Mill arrived" }));
        expect(await screen.findByText("Arrival unavailable")).toBeInTheDocument();
    });
});
