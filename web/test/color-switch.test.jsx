import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ColorSwitch from "../src/components/ColorSwitch.jsx";

afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
    delete document.documentElement.dataset.colors;
});

describe("ColorSwitch", () => {
    it("shows the Colors fieldset and all three radio choices", () => {
        render(<ColorSwitch />);

        const fieldset = screen.getByRole("group", { name: "Colors" });
        expect(within(fieldset).getByRole("radio", { name: "Light" })).toBeInTheDocument();
        expect(within(fieldset).getByRole("radio", { name: "Dark" })).toBeInTheDocument();
        expect(within(fieldset).getByRole("radio", { name: "Auto" })).toBeChecked();
    });

    it("uses and applies a saved choice immediately, and persists changes across reopening", () => {
        window.localStorage.setItem("shelfwise.colors", "dark");
        const firstRender = render(<ColorSwitch />);

        expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
        expect(document.documentElement.dataset.colors).toBe("dark");

        fireEvent.click(screen.getByRole("radio", { name: "Light" }));
        expect(window.localStorage.getItem("shelfwise.colors")).toBe("light");
        expect(document.documentElement.dataset.colors).toBe("light");
        firstRender.unmount();

        render(<ColorSwitch />);
        expect(screen.getByRole("radio", { name: "Light" })).toBeChecked();
        expect(document.documentElement.dataset.colors).toBe("light");
    });

    it.each([null, "unknown"])("selects Auto for saved value %s", (saved) => {
        if (saved !== null) window.localStorage.setItem("shelfwise.colors", saved);
        render(<ColorSwitch />);

        expect(screen.getByRole("radio", { name: "Auto" })).toBeChecked();
        expect(document.documentElement.dataset.colors).toBe("auto");
    });

    it("falls back to Auto when storage cannot be read", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("storage unavailable");
        });
        render(<ColorSwitch />);

        expect(screen.getByRole("radio", { name: "Auto" })).toBeChecked();
        expect(document.documentElement.dataset.colors).toBe("auto");
    });

    it("remains interactive when storage cannot save", () => {
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("storage unavailable");
        });
        render(<ColorSwitch />);

        fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
        expect(screen.getByRole("radio", { name: "Dark" })).toBeChecked();
        expect(document.documentElement.dataset.colors).toBe("dark");
        fireEvent.click(screen.getByRole("radio", { name: "Light" }));
        expect(screen.getByRole("radio", { name: "Light" })).toBeChecked();
        expect(document.documentElement.dataset.colors).toBe("light");
    });
});
