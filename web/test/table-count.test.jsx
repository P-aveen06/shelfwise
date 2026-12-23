import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import DataTable from "../src/components/DataTable.jsx";

const columns = [{ header: "Name", render: (row) => row.name }];
const rows = [{ id: 1, name: "A" }, { id: 2, name: "B" }];

describe("DataTable count", () => {
    it("has no count for one row", () => {
        render(<DataTable columns={columns} rows={[rows[0]]} emptyText="None" />);
        expect(screen.queryByText(/in this list/)).not.toBeInTheDocument();
    });

    it("shows the count after the table wrapper with two rows", () => {
        const { container } = render(<DataTable columns={columns} rows={rows} emptyText="None" />);
        const wrapper = container.querySelector(".table-wrap");
        expect(wrapper.nextElementSibling).toHaveTextContent("2 in this list");
        expect(wrapper.nextElementSibling).toHaveClass("table-count");
    });

    it("has no count for no rows", () => {
        render(<DataTable columns={columns} rows={[]} emptyText="None" />);
        expect(screen.queryByText(/in this list/)).not.toBeInTheDocument();
    });

    it("includes the requested CSS rules", () => {
        const css = readFileSync("src/styles.css", "utf8");
        for (const selector of [".empty", ".form", ".field", ".field input", ".choice-field", ".notice", ".button", ".table-wrap", "table", "th, td", "th", ".form > :not(.field, .button)", ".form > .button", ".choice", ".choice:has(input:checked)", ".button:hover", "td", ".table-wrap td > a", ".table-wrap td > a:hover", "tbody tr:hover", "tbody tr:last-child td", ".table-wrap td .button", ".table-wrap td .button.danger", ".table-count", ".empty p", ".empty strong", ".empty svg"]) {
            expect(css).toContain(`${selector} {`);
        }
    });
});
