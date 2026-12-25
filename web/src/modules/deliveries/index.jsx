import { useCallback, useState } from "react";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { useLoad } from "../../hooks/use-load.js";

function DeliveriesPage() {
    const loadDeliveries = useCallback(() => request("GET", "/deliveries"), []);
    const { data: deliveries, error, reload } = useLoad(loadDeliveries, [loadDeliveries]);
    const [arrivalDate, setArrivalDate] = useState("");
    const [arrivalError, setArrivalError] = useState(null);

    async function addDelivery(values) {
        await request("POST", "/deliveries", {
            sender: values.sender,
            expectedOn: values.expectedOn,
            boxes: Number(values.boxes),
        });
        await reload();
    }

    async function arrive(delivery) {
        setArrivalError(null);
        try {
            await request("POST", `/deliveries/${delivery.id}/arrive`, { arrivedOn: arrivalDate });
            await reload();
        } catch (failure) {
            setArrivalError(failure);
        }
    }

    const columns = [
        { header: "Sender", render: (delivery) => delivery.sender },
        { header: "Expected date", render: (delivery) => delivery.expectedOn },
        { header: "Boxes", render: (delivery) => `${delivery.boxes} boxes` },
        { header: "Status", render: (delivery) => delivery.arrivedOn ? `Arrived ${delivery.arrivedOn}` : "Open" },
        { header: "Arrival", render: (delivery) => delivery.arrivedOn ? null : <ActionButton variant="primary" onClick={() => arrive(delivery)} onError={setArrivalError}>Mark {delivery.sender} arrived</ActionButton> },
    ];

    return <main>
        <h2>Deliveries</h2>
        <Notice>{error?.message}</Notice>
        <Notice>{arrivalError?.message}</Notice>
        <DataTable columns={columns} rows={[...(deliveries ?? [])].sort((a, b) => a.expectedOn.localeCompare(b.expectedOn) || a.id - b.id)} emptyText="No deliveries planned" />
        <Field label="Arrival date" name="arrivalDate" type="date" value={arrivalDate} onChange={setArrivalDate} />
        <Form initialValues={{ sender: "", expectedOn: "", boxes: "" }} submitLabel="Add delivery" onSubmit={addDelivery}>
            <><Field label="Sender" name="sender" /><Field label="Expected date" name="expectedOn" type="date" /><Field label="Boxes" name="boxes" type="number" inputMode="numeric" /></>
        </Form>
    </main>;
}

export default { menu: { label: "Deliveries", to: "/deliveries", order: 90 }, routes: [{ path: "/deliveries", element: <DeliveriesPage /> }] };
