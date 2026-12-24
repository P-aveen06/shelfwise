import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import checklists from "../src/modules/checklists/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
const enter = (value) => fireEvent.change(screen.getByLabelText("New step"), { target: { value } });
const step = (id, text, moment = "opening") => ({ id, text, moment });

async function loaded(items = []) {
    request.mockResolvedValueOnce(items);
    renderApp("/checklists", { modules: [checklists] });
    await screen.findByRole("heading", { name: "Checklists" });
}

describe("Checklists module", () => {
    it("opens the empty page from the Checklists menu and shows the add form", async () => {
        expect(checklists.menu).toEqual({ label: "Checklists", to: "/checklists", order: 120 });
        request.mockResolvedValueOnce([]);
        renderApp("/", { modules: [checklists] });
        fireEvent.click(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Checklists" }));
        expect(await screen.findByText("No steps yet")).toBeInTheDocument();
        expect(screen.getByLabelText("New step")).toBeInTheDocument();
        expect(screen.getByRole("radio", { name: "Opening" })).toBeChecked();
        expect(screen.getByRole("radio", { name: "Closing" })).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Add step" })).toBeInTheDocument();
    });

    it("adds each moment and displays text and moment together", async () => {
        await loaded();
        enter("Open shop");
        request.mockResolvedValueOnce(step(1, "Open shop")).mockResolvedValueOnce([step(1, "Open shop")]);
        fireEvent.click(screen.getByRole("button", { name: "Add step" }));
        expect(await screen.findByText("Open shop opening")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/checklist-steps", { text: "Open shop", moment: "opening" });

        enter("Close shop");
        fireEvent.click(screen.getByRole("radio", { name: "Closing" }));
        request.mockResolvedValueOnce(step(2, "Close shop", "closing")).mockResolvedValueOnce([step(1, "Open shop"), step(2, "Close shop", "closing")]);
        fireEvent.click(screen.getByRole("button", { name: "Add step" }));
        expect(await screen.findByText("Close shop closing")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/checklist-steps", { text: "Close shop", moment: "closing" });
    });

    it("keeps an added step visible after loading the page again", async () => {
        await loaded();
        enter("Turn on lights");
        request.mockResolvedValueOnce(step(3, "Turn on lights")).mockResolvedValueOnce([step(3, "Turn on lights")]);
        fireEvent.click(screen.getByRole("button", { name: "Add step" }));
        expect(await screen.findByText("Turn on lights opening")).toBeInTheDocument();
        request.mockResolvedValueOnce([step(3, "Turn on lights")]);
        renderApp("/checklists", { modules: [checklists] });
        expect(await screen.findByText("Turn on lights opening")).toBeInTheDocument();
    });

    it("deletes only the named step and shows delete failures", async () => {
        await loaded([step(1, "Turn on lights"), step(2, "Lock gate")]);
        request.mockResolvedValueOnce({}).mockResolvedValueOnce([step(2, "Lock gate")]);
        fireEvent.click(screen.getByRole("button", { name: "Delete Turn on lights" }));
        await waitFor(() => expect(screen.queryByText("Turn on lights opening")).not.toBeInTheDocument());
        expect(screen.getByText("Lock gate opening")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("DELETE", "/checklist-steps/1");
        request.mockRejectedValueOnce(new Error("Delete unavailable"));
        fireEvent.click(screen.getByRole("button", { name: "Delete Lock gate" }));
        expect(await screen.findByText("Delete unavailable")).toBeInTheDocument();
    });

    it("shows required validation and retains text after add rejection", async () => {
        await loaded();
        request.mockRejectedValueOnce(new Error("text is required"));
        fireEvent.click(screen.getByRole("button", { name: "Add step" }));
        expect(await screen.findByText("text is required")).toBeInTheDocument();
        enter("Keep this text");
        request.mockRejectedValueOnce(new Error("Add unavailable"));
        fireEvent.click(screen.getByRole("button", { name: "Add step" }));
        expect(await screen.findByText("Add unavailable")).toBeInTheDocument();
        expect(screen.getByLabelText("New step")).toHaveValue("Keep this text");
    });

    it("shows list failures", async () => {
        request.mockRejectedValueOnce(new Error("List unavailable"));
        renderApp("/checklists", { modules: [checklists] });
        expect(await screen.findByText("List unavailable")).toBeInTheDocument();
    });
});
