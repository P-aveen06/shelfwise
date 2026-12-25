import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { request } from "../src/api.js";
import giftCards from "../src/modules/gift-cards/index.jsx";
import { renderApp } from "./support.jsx";

vi.mock("../src/api.js", () => ({ request: vi.fn() }));
const enter = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const card = { id: 1, number: "GC-0001", buyer: "Asha Rao", amountCents: 5000, soldOn: "2027-01-04", leftCents: 5000 };

async function open(rows = []) {
    request.mockResolvedValueOnce(rows);
    renderApp("/gift-cards", { modules: [giftCards] });
    await screen.findByRole("heading", { name: "Gift cards" });
}

function fill(buyer, amount, date) {
    enter("Buyer", buyer);
    enter("Amount", amount);
    enter("Sale date", date);
    fireEvent.click(screen.getByRole("button", { name: "Sell gift card" }));
}

describe("Gift cards module", () => {
    it("exports order 100 and navigates to the empty page", async () => {
        expect(giftCards.menu).toEqual({ label: "Gift cards", to: "/gift-cards", order: 100 });
        expect(giftCards.routes[0].path).toBe("/gift-cards");
        request.mockResolvedValueOnce([]);
        renderApp("/", { modules: [giftCards] });
        fireEvent.click(screen.getByRole("link", { name: "Gift cards" }));
        expect(await screen.findByText("No gift cards yet")).toBeInTheDocument();
        expect(screen.getByRole("heading", { name: "Gift cards" })).toBeInTheDocument();
    });

    it("renders the sale fields and action", async () => {
        await open();
        for (const label of ["Buyer", "Amount", "Sale date"]) expect(screen.getByLabelText(label)).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Sell gift card" })).toBeInTheDocument();
    });

    it("sells a card in cents, displays it, and refreshes", async () => {
        await open();
        request.mockResolvedValueOnce(card).mockResolvedValueOnce([card]);
        fill("Asha Rao", "50.00", "2027-01-04");
        expect(await screen.findByText("GC-0001")).toBeInTheDocument();
        expect(screen.getByText("Asha Rao")).toBeInTheDocument();
        expect(screen.getByText("50.00 left")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/gift-cards", { buyer: "Asha Rao", amountCents: 5000, soldOn: "2027-01-04" });
        await waitFor(() => expect(request).toHaveBeenLastCalledWith("GET", "/gift-cards"));
    });

    it("shows below-minimum API errors and accepts the minimum amount", async () => {
        await open();
        request.mockRejectedValueOnce(new Error("amountCents must be at least 500"));
        fill("Nora Patel", "1.00", "2027-02-11");
        expect(await screen.findByRole("alert")).toHaveTextContent("amountCents must be at least 500");
        request.mockResolvedValueOnce(card).mockResolvedValueOnce([card]);
        fill("Nora Patel", "5.00", "2027-02-11");
        expect(await screen.findByText("GC-0001")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/gift-cards", { buyer: "Nora Patel", amountCents: 500, soldOn: "2027-02-11" });
    });

    it("shows list errors", async () => {
        request.mockRejectedValueOnce(new Error("Gift cards unavailable"));
        renderApp("/gift-cards", { modules: [giftCards] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Gift cards unavailable");
    });

    it("shows sale errors and retains entered values", async () => {
        await open();
        request.mockRejectedValueOnce(new Error("Sale unavailable"));
        fill("Asha Rao", "50.00", "2027-01-04");
        expect(await screen.findByRole("alert")).toHaveTextContent("Sale unavailable");
        expect(screen.getByLabelText("Buyer")).toHaveValue("Asha Rao");
        expect(screen.getByLabelText("Amount")).toHaveValue("50.00");
        expect(screen.getByLabelText("Sale date")).toHaveValue("2027-01-04");
    });

    it("links listed cards to their detail pages", async () => {
        await open([card, { ...card, id: 2, number: "GC-0002", leftCents: 3000 }]);
        expect(screen.getByRole("link", { name: "GC-0001" })).toHaveAttribute("href", "/gift-cards/1");
        expect(screen.getByRole("link", { name: "GC-0002" })).toHaveAttribute("href", "/gift-cards/2");
    });

    async function openDetail(cardData = card, uses = []) {
        request.mockResolvedValueOnce(cardData).mockResolvedValueOnce(uses);
        renderApp(`/gift-cards/${cardData.id}`, { modules: [giftCards] });
        await screen.findByRole("heading", { name: cardData.number });
    }

    it("shows an unused card, its remaining balance, and use form", async () => {
        await openDetail();
        expect(screen.getByText("50.00 left")).toBeInTheDocument();
        expect(screen.getAllByText("Not used yet").length).toBeGreaterThan(0);
        expect(screen.getByLabelText("Amount used")).toBeInTheDocument();
        expect(screen.getByLabelText("Date used")).toBeInTheDocument();
        expect(screen.getByRole("button", { name: "Use card" })).toBeInTheDocument();
    });

    it("uses a card and reloads its balance and history", async () => {
        await openDetail();
        request.mockResolvedValueOnce({ id: 1, amountCents: 1200, usedOn: "2027-01-09", leftCents: 3800 })
            .mockResolvedValueOnce({ ...card, leftCents: 3800 })
            .mockResolvedValueOnce([{ id: 1, amountCents: 1200, usedOn: "2027-01-09", leftCents: 3800 }]);
        enter("Amount used", "12.00");
        enter("Date used", "2027-01-09");
        fireEvent.click(screen.getByRole("button", { name: "Use card" }));
        expect(await screen.findAllByText("38.00 left")).toHaveLength(2);
        expect(screen.getByText("2027-01-09")).toBeInTheDocument();
        expect(screen.getByText("12.00")).toBeInTheDocument();
        expect(request).toHaveBeenCalledWith("POST", "/gift-cards/1/uses", { amountCents: 1200, usedOn: "2027-01-09" });
    });

    it("shows submission errors and retains amount and date", async () => {
        await openDetail();
        request.mockRejectedValueOnce(new Error("Not enough left on this card"));
        enter("Amount used", "50.01");
        enter("Date used", "2027-01-09");
        fireEvent.click(screen.getByRole("button", { name: "Use card" }));
        expect(await screen.findByRole("alert")).toHaveTextContent("Not enough left on this card");
        expect(screen.getByLabelText("Amount used")).toHaveValue("50.01");
        expect(screen.getByLabelText("Date used")).toHaveValue("2027-01-09");
    });

    it("handles a rejected card request", async () => {
        request.mockRejectedValueOnce(new Error("Card unavailable")).mockResolvedValueOnce([]);
        renderApp("/gift-cards/1", { modules: [giftCards] });
        expect(await screen.findByRole("alert")).toHaveTextContent("Card unavailable");
    });

    it("handles a rejected history request", async () => {
        request.mockResolvedValueOnce(card).mockRejectedValueOnce(new Error("History unavailable"));
        renderApp("/gift-cards/1", { modules: [giftCards] });
        expect(await screen.findByRole("alert")).toHaveTextContent("History unavailable");
        expect(screen.getByRole("heading", { name: card.number })).toBeInTheDocument();
    });
});
