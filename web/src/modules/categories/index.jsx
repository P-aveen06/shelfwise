import { useCallback, useState } from "react";
import { Link } from "react-router";
import { request } from "../../api.js";
import ActionButton from "../../components/ActionButton.jsx";
import DataTable from "../../components/DataTable.jsx";
import Field from "../../components/Field.jsx";
import Form from "../../components/Form.jsx";
import Notice from "../../components/Notice.jsx";
import { useLoad } from "../../hooks/use-load.js";

function CategoriesPage() {
    const loadCategories = useCallback(() => request("GET", "/categories"), []);
    const { data, error, reload } = useLoad(loadCategories, []);
    const [editing, setEditing] = useState(null);
    const [actionError, setActionError] = useState(null);
    const categories = data ?? [];

    async function addCategory(values) {
        setActionError(null);
        await request("POST", "/categories", { name: values.name });
        reload();
    }

    async function renameCategory(category, values) {
        setActionError(null);
        await request("PATCH", `/categories/${category.id}`, { name: values.name });
        setEditing(null);
        reload();
    }

    async function deleteCategory(category) {
        setActionError(null);
        await request("DELETE", `/categories/${category.id}`);
        reload();
    }

    const columns = [
        { header: "Category", render: (category) => <Link to={`/products?category=${category.id}`}>{category.name}</Link> },
        { header: "Products", render: (category) => `${category.productCount} ${category.productCount === 1 ? "product" : "products"}` },
        {
            header: "Change",
            render: (category) => (
                <div className="row-actions">
                    <ActionButton onClick={() => { setActionError(null); setEditing(category.id); }}>Rename {category.name}</ActionButton>
                    <ActionButton variant="danger" onClick={() => deleteCategory(category)} onError={setActionError}>Delete {category.name}</ActionButton>
                </div>
            ),
        },
    ];

    return (
        <section>
            <h1>Categories</h1>
            <p className="lead">Sort your products into groups, such as Drinks or Stationery.</p>
            <Notice>{error?.message}</Notice>
            <Notice>{actionError?.message}</Notice>
            <DataTable columns={columns} rows={categories} emptyText="No categories yet" emptyHint="Add the first group with the form below. Then choose it on a product's page." />
            {categories.map((category) => editing === category.id ? (
                <Form key={category.id} initialValues={{ name: category.name }} submitLabel="Save name" onSubmit={(values) => renameCategory(category, values)} onCancel={() => setEditing(null)}>
                    <Field label={`New name for ${category.name}`} name="name" />
                </Form>
            ) : null)}
            <Form initialValues={{ name: "" }} submitLabel="Add category" onSubmit={addCategory}>
                <Field label="Category name" name="name" />
            </Form>
        </section>
    );
}

export default {
    menu: { label: "Categories", to: "/categories", order: 12 },
    routes: [{ path: "/categories", element: <CategoriesPage /> }],
};
