import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useSavedChoice } from "../src/hooks/use-saved-choice.js";

afterEach(() => {
    cleanup();
    window.localStorage.clear();
    vi.restoreAllMocks();
});

function Probe() {
    const [choice, choose] = useSavedChoice("choice", ["Shelf", "List"]);
    return <><p>{choice}</p><button onClick={() => choose("List")}>Choose List</button></>;
}

describe("useSavedChoice", () => {
    it("uses the first value when empty and restores a saved value after remounting", () => {
        const view = render(<Probe />);
        expect(screen.getByText("Shelf")).toBeInTheDocument();
        fireEvent.click(screen.getByRole("button", { name: "Choose List" }));
        expect(screen.getByText("List")).toBeInTheDocument();
        expect(window.localStorage.getItem("choice")).toBe("List");
        view.unmount();
        render(<Probe />);
        expect(screen.getByText("List")).toBeInTheDocument();
    });

    it("falls back for an unknown saved value", () => {
        window.localStorage.setItem("choice", "Other");
        render(<Probe />);
        expect(screen.getByText("Shelf")).toBeInTheDocument();
    });

    it("falls back when reading localStorage fails", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => { throw new Error("denied"); });
        render(<Probe />);
        expect(screen.getByText("Shelf")).toBeInTheDocument();
    });

    it("keeps the chosen value when saving localStorage fails", () => {
        render(<Probe />);
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => { throw new Error("denied"); });
        fireEvent.click(screen.getByRole("button", { name: "Choose List" }));
        expect(screen.getByText("List")).toBeInTheDocument();
    });
});
