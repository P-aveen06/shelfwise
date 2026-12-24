import { useCallback, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import ChoiceField from "../../components/ChoiceField.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { useLoad } from "../../hooks/use-load.js";

function ChecklistsPage() {
    const loadSteps = useCallback(() => request("GET", "/checklist-steps"), []);
    const { data: steps, error, reload } = useLoad(loadSteps, [loadSteps]);
    const [deleteError, setDeleteError] = useState(null);

    async function addStep(values) {
        await request("POST", "/checklist-steps", { text: values.text, moment: values.moment });
        await reload();
    }

    async function deleteStep(step) {
        setDeleteError(null);
        await request("DELETE", `/checklist-steps/${step.id}`);
        await reload();
    }

    const columns = [
        { header: "Step", render: (step) => step.text },
        { header: "Moment", render: (step) => step.moment },
        { header: "Actions", render: (step) => <ActionButton variant="danger" onClick={() => deleteStep(step)} onError={setDeleteError}>Delete {step.text}</ActionButton> },
    ];

    return <main>
        <h2>Checklists</h2>
        <Notice>{error?.message}</Notice>
        <Notice>{deleteError?.message}</Notice>
        <DataTable columns={columns} rows={steps ?? []} emptyText="No steps yet" />
        <Form initialValues={{ text: "", moment: "opening" }} submitLabel="Add step" onSubmit={addStep}>
            <><Field label="New step" name="text" /><ChoiceField label="Moment" name="moment" choices={[{ value: "opening", label: "Opening" }, { value: "closing", label: "Closing" }]} /></>
        </Form>
    </main>;
}

export default { menu: { label: "Checklists", to: "/checklists", order: 120 }, routes: [{ path: "/checklists", element: <ChecklistsPage /> }] };
