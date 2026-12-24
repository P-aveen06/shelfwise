import { useCallback, useState } from "react";
import { Link } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import ChoiceField from "../../components/ChoiceField.jsx";
import CheckboxField from "../../components/CheckboxField.jsx";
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
        { header: "Step", render: (step) => `${step.text} ${step.moment}` },
        { header: "Actions", render: (step) => <ActionButton variant="danger" onClick={() => deleteStep(step)} onError={setDeleteError}>Delete {step.text}</ActionButton> },
    ];

    return <main>
        <h2>Checklists</h2>
        <Link to="/checklists/day">Tick off a day</Link>
        <Notice>{error?.message}</Notice>
        <Notice>{deleteError?.message}</Notice>
        <DataTable columns={columns} rows={steps ?? []} emptyText="No steps yet" />
        <Form initialValues={{ text: "", moment: "opening" }} submitLabel="Add step" onSubmit={addStep}>
            <><Field label="New step" name="text" /><ChoiceField label="Moment" name="moment" choices={[{ value: "opening", label: "Opening" }, { value: "closing", label: "Closing" }]} /></>
        </Form>
    </main>;
}

function ChecklistDayPage() {
    const [day, setDay] = useState(null);
    const [tickError, setTickError] = useState(null);

    async function openDay(values) {
        const result = await request("GET", `/checklist-days/${values.date}`);
        setDay(result);
        setTickError(null);
    }

    async function updateTick(step, done) {
        setTickError(null);
        try {
            await request("PUT", `/checklist-days/${day.date}/steps/${step.id}`, { done });
            setDay((current) => ({
                ...current,
                doneCount: current.doneCount + (done ? 1 : -1),
                steps: current.steps.map((item) => item.id === step.id ? { ...item, done } : item),
            }));
        } catch (error) {
            setTickError(error);
        }
    }

    const columns = [
        { header: "Step", render: (step) => step.text },
        { header: "Moment", render: (step) => step.moment },
        { header: "Done", render: (step) => <CheckboxField label={step.text} name={`step-${step.id}`} value={step.done} onChange={(done) => updateTick(step, done)} /> },
    ];

    let dayContent = null;
    if (day && day.steps.length === 0) dayContent = <p>Add steps first</p>;
    if (day && day.steps.length > 0) {
        dayContent = <><p>{day.doneCount} of {day.totalCount} done</p><DataTable columns={columns} rows={day.steps} emptyText="Add steps first" /></>;
    }

    return <main>
        <h2>Checklist for a day</h2>
        <Form key={day?.date ?? "new-day"} initialValues={{ date: day?.date ?? "" }} submitLabel="Open day" onSubmit={openDay}>
            <Field label="Day" name="date" type="date" />
        </Form>
        <Notice>{tickError?.message}</Notice>
        {dayContent}
    </main>;
}

export default { menu: { label: "Checklists", to: "/checklists", order: 120 }, routes: [{ path: "/checklists/day", element: <ChecklistDayPage /> }, { path: "/checklists", element: <ChecklistsPage /> }] };
