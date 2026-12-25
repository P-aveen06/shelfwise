import { useCallback, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { useLoad } from "../../hooks/use-load.js";

function RequestsPage() {
    const loadRequests = useCallback(() => request("GET", "/requests"), []);
    const { data: requests, error, reload } = useLoad(loadRequests, [loadRequests]);
    const [deleteError, setDeleteError] = useState(null);

    async function addRequest(values) {
        await request("POST", "/requests", { item: values.item, askedOn: values.askedOn });
        await reload();
    }

    async function deleteRequest(item) {
        setDeleteError(null);
        await request("DELETE", `/requests/${item.id}`);
        await reload();
    }

    const columns = [
        { header: "Item", render: (item) => item.item },
        { header: "Requests", render: (item) => <>Asked {item.count} time{item.count === 1 ? "" : "s"}<br />Last on {item.lastAskedOn}</> },
        { header: "Actions", render: (item) => <ActionButton variant="danger" onClick={() => deleteRequest(item)} onError={setDeleteError}>Delete {item.item}</ActionButton> },
    ];

    return <main>
        <h2>Wanted items</h2>
        <Notice>{error?.message}</Notice>
        <Notice>{deleteError?.message}</Notice>
        <DataTable columns={columns} rows={[...(requests ?? [])].sort((left, right) => right.count - left.count || left.item.localeCompare(right.item))} emptyText="Nobody asked for anything yet" />
        <Form initialValues={{ item: "", askedOn: "" }} submitLabel="Add request" onSubmit={addRequest}>
            <><Field label="Item" name="item" /><Field label="Date asked" name="askedOn" type="date" /></>
        </Form>
    </main>;
}

export default { menu: { label: "Wanted items", to: "/requests", order: 140 }, routes: [{ path: "/requests", element: <RequestsPage /> }] };
