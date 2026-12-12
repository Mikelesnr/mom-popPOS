import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import toast from "react-hot-toast";
import { useLiveQuery } from "dexie-react-hooks";
import { db, saveCatalogLocal } from "@/Utils/db";
import {
    X,
    Plus,
    Trash2,
    Loader2,
    ChefHat,
    Pencil,
    Settings2,
} from "lucide-react";
import CategoryManager from "@/Components/Stock/CategoryManager";

const EMPTY_FORM = {
    id: null,
    product_id: null, // set only when editing (used to hide it from ingredient picker)
    category_id: "",
    name: "",
    selling_price: "",
    is_bar: false,
    is_kitchen: false,
    ingredients: [],
};

export default function RecipesManager({ open, onClose }) {
    const currentShopId = localStorage.getItem("terminal_shop_id");

    const catalog = useLiveQuery(
        () => db.catalogs.get(currentShopId),
        [currentShopId]
    );
    const categories = useLiveQuery(
        () =>
            db.categories
                .where("shop_id")
                .equals(currentShopId)
                .toArray(),
        [currentShopId]
    );

    const [recipes, setRecipes] = useState([]);
    const [loadingList, setLoadingList] = useState(false);
    const [form, setForm] = useState(EMPTY_FORM);
    const [saving, setSaving] = useState(false);
    const [showCategoryManager, setShowCategoryManager] = useState(false);

    const allProducts = useMemo(() => {
        const menu = catalog?.menu || [];
        return menu.flatMap((c) => c.products || []);
    }, [catalog]);

    useEffect(() => {
        if (!open) return;
        setLoadingList(true);
        axios
            .get(route("recipes.index"))
            .then((res) => setRecipes(Array.isArray(res.data) ? res.data : []))
            .catch(() => toast.error("Failed to load recipes."))
            .finally(() => setLoadingList(false));
    }, [open]);

    useEffect(() => {
        if (!open) setForm(EMPTY_FORM);
    }, [open]);

    if (!open) return null;

    const setCategory = (categoryId) => {
        const cat = (categories || []).find((c) => c.id === categoryId);
        setForm((f) => ({
            ...f,
            category_id: categoryId,
            is_bar: cat ? !!cat.is_bar : f.is_bar,
            is_kitchen: cat ? !!cat.is_kitchen : f.is_kitchen,
        }));
    };

    const addIngredientRow = () =>
        setForm((f) => ({
            ...f,
            ingredients: [
                ...f.ingredients,
                { ingredient_product_id: "", quantity: "" },
            ],
        }));

    const updateIngredient = (index, field, value) =>
        setForm((f) => ({
            ...f,
            ingredients: f.ingredients.map((row, i) =>
                i === index ? { ...row, [field]: value } : row
            ),
        }));

    const removeIngredient = (index) =>
        setForm((f) => ({
            ...f,
            ingredients: f.ingredients.filter((_, i) => i !== index),
        }));

    const startEdit = (recipe) => {
        setForm({
            id: recipe.id,
            product_id: recipe.product_id,
            category_id: recipe.product?.category_id || "",
            name: recipe.name || recipe.product?.name || "",
            selling_price: recipe.product?.selling_price ?? "",
            is_bar: !!recipe.is_bar,
            is_kitchen: !!recipe.is_kitchen,
            ingredients: (recipe.ingredients || []).map((i) => ({
                ingredient_product_id: i.ingredient_product_id,
                quantity: i.quantity,
            })),
        });
    };

    const resetForm = () => setForm(EMPTY_FORM);

    const refreshCatalogAndList = async () => {
        const [catRes, listRes] = await Promise.all([
            fetch("/inventory/sync-catalog"),
            axios.get(route("recipes.index")),
        ]);
        if (catRes.ok) {
            const data = await catRes.json();
            await saveCatalogLocal(currentShopId, {
                menu: data.menu,
                shot_sizes: data.shot_sizes,
            });
        }
        setRecipes(Array.isArray(listRes.data) ? listRes.data : []);
    };

    const save = async () => {
        if (!form.category_id) return toast.error("Pick a category.");
        if (!form.name.trim()) return toast.error("Give the recipe a name.");
        if (form.selling_price === "" || Number(form.selling_price) < 0) {
            return toast.error("Set a selling price.");
        }
        const clean = form.ingredients.filter(
            (i) => i.ingredient_product_id && Number(i.quantity) > 0
        );
        if (clean.length === 0) return toast.error("Add at least one ingredient.");
        if (
            form.product_id &&
            clean.some((i) => i.ingredient_product_id === form.product_id)
        ) {
            return toast.error("A recipe cannot use itself as an ingredient.");
        }

        setSaving(true);
        try {
            const payload = {
                category_id: form.category_id,
                name: form.name.trim(),
                selling_price: Number(form.selling_price),
                is_bar: form.is_bar,
                is_kitchen: form.is_kitchen,
                ingredients: clean.map((i) => ({
                    ingredient_product_id: i.ingredient_product_id,
                    quantity: Number(i.quantity),
                })),
            };
            if (form.id) {
                await axios.put(route("recipes.update", form.id), payload);
            } else {
                await axios.post(route("recipes.store"), payload);
            }
            toast.success(form.id ? "Recipe updated." : "Recipe created.");
            await refreshCatalogAndList();
            resetForm();
        } catch (err) {
            toast.error(
                err?.response?.data?.message ||
                err?.response?.data?.errors?.name?.[0] ||
                "Save failed."
            );
        } finally {
            setSaving(false);
        }
    };

    const deleteRecipe = async (recipe) => {
        if (
            !window.confirm(
                `Delete the recipe "${recipe.name}"? This removes its menu item too.`
            )
        ) {
            return;
        }
        try {
            await axios.delete(route("recipes.destroy", recipe.id));
            toast.success("Recipe deleted.");
            await refreshCatalogAndList();
            if (form.id === recipe.id) resetForm();
        } catch (err) {
            if (err?.response?.status === 409) {
                toast.error(err.response.data.message, { duration: 6000 });
            } else {
                toast.error("Delete failed.");
            }
        }
    };

    const deactivateRecipe = async (recipe) => {
        try {
            await axios.put(route("recipes.update", recipe.id), {
                is_active: false,
            });
            toast.success("Recipe hidden from the menu.");
            await refreshCatalogAndList();
            if (form.id === recipe.id) resetForm();
        } catch {
            toast.error("Could not deactivate.");
        }
    };

    const isEditing = !!form.id;

    return (
        <div
            className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4"
            onClick={onClose}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className="bg-white w-full sm:max-w-4xl sm:rounded-2xl rounded-t-2xl shadow-xl max-h-[90vh] flex flex-col"
            >
                <div className="flex items-center justify-between p-4 border-b border-gray-100">
                    <h3 className="font-bold text-gray-900 flex items-center gap-2">
                        <ChefHat className="w-5 h-5 text-blue-600" /> Recipe
                        Builder
                    </h3>
                    <button
                        onClick={onClose}
                        className="text-gray-400 hover:text-gray-600"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-5 gap-4 overflow-hidden">
                    {/* Left: existing recipes */}
                    <div className="md:col-span-2 border-r border-gray-100 p-4 overflow-y-auto max-h-[70vh]">
                        <div className="flex items-center justify-between mb-2">
                            <h4 className="text-sm font-semibold text-gray-700">
                                Existing recipes
                            </h4>
                            <button
                                type="button"
                                onClick={resetForm}
                                className="text-xs text-blue-600 font-medium"
                            >
                                + New
                            </button>
                        </div>
                        {loadingList ? (
                            <div className="flex items-center gap-2 text-sm text-gray-500 py-6 justify-center">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                Loading…
                            </div>
                        ) : recipes.length === 0 ? (
                            <p className="text-sm text-gray-400 italic py-6 text-center">
                                No recipes yet.
                            </p>
                        ) : (
                            <ul className="space-y-2">
                                {recipes.map((r) => (
                                    <li
                                        key={r.id}
                                        className={`rounded-lg border p-2 ${form.id === r.id
                                            ? "border-blue-400 bg-blue-50"
                                            : "border-gray-200"
                                            }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <p className="font-medium text-gray-900 truncate">
                                                    {r.name}
                                                    {!r.is_active && (
                                                        <span className="ml-2 text-[10px] uppercase tracking-wide text-stone-500">
                                                            inactive
                                                        </span>
                                                    )}
                                                </p>
                                                <p className="text-xs text-gray-500">
                                                    {r.product?.category?.name} ·{" "}
                                                    {r.ingredients?.length || 0}{" "}
                                                    ing.
                                                    {r.product?.selling_price
                                                        ? ` · $${Number(
                                                            r.product
                                                                .selling_price
                                                        ).toFixed(2)}`
                                                        : ""}
                                                </p>
                                            </div>
                                            <div className="flex flex-col gap-1 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => startEdit(r)}
                                                    className="text-blue-600 hover:text-blue-800"
                                                    title="Edit"
                                                >
                                                    <Pencil className="w-4 h-4" />
                                                </button>
                                                {r.is_active ? (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            deactivateRecipe(r)
                                                        }
                                                        className="text-amber-600 hover:text-amber-800 text-[10px] font-semibold uppercase"
                                                        title="Hide from menu"
                                                    >
                                                        Hide
                                                    </button>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() =>
                                                            deleteRecipe(r)
                                                        }
                                                        className="text-red-600 hover:text-red-800"
                                                        title="Delete"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    {/* Right: form */}
                    <div className="md:col-span-3 p-4 overflow-y-auto max-h-[70vh] space-y-4">
                        {/* Category with Manage button, matching ProductForm */}
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Category
                            </label>
                            <div className="relative">
                                <select
                                    value={form.category_id}
                                    onChange={(e) => setCategory(e.target.value)}
                                    className="w-full border border-gray-300 rounded-lg px-3 py-2 pr-24 text-sm"
                                >
                                    <option value="">Select category…</option>
                                    {(categories || []).map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.name}
                                            {c.is_bar ? " (bar)" : ""}
                                            {c.is_kitchen ? " (kitchen)" : ""}
                                        </option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    onClick={() => setShowCategoryManager(true)}
                                    className="absolute right-2 top-1.5 flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 px-2 py-1 rounded-md hover:bg-blue-50"
                                >
                                    <Settings2 className="w-3.5 h-3.5" />
                                    Manage
                                </button>
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Recipe name
                            </label>
                            <input
                                value={form.name}
                                onChange={(e) =>
                                    setForm((f) => ({ ...f, name: e.target.value }))
                                }
                                placeholder="e.g. Mojito"
                                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                Selling price
                            </label>
                            <input
                                type="number"
                                step="0.01"
                                min="0"
                                value={form.selling_price}
                                onChange={(e) =>
                                    setForm((f) => ({
                                        ...f,
                                        selling_price: e.target.value,
                                    }))
                                }
                                placeholder="0.00"
                                className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                            />
                        </div>

                        <div className="flex gap-4">
                            <label className="flex items-center gap-2 text-sm text-gray-700">
                                <input
                                    type="checkbox"
                                    checked={form.is_bar}
                                    onChange={(e) =>
                                        setForm((f) => ({
                                            ...f,
                                            is_bar: e.target.checked,
                                        }))
                                    }
                                />
                                Bar recipe
                            </label>
                            <label className="flex items-center gap-2 text-sm text-gray-700">
                                <input
                                    type="checkbox"
                                    checked={form.is_kitchen}
                                    onChange={(e) =>
                                        setForm((f) => ({
                                            ...f,
                                            is_kitchen: e.target.checked,
                                        }))
                                    }
                                />
                                Kitchen recipe
                            </label>
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <label className="block text-sm font-medium text-gray-700">
                                    Ingredients (in base units)
                                </label>
                                <button
                                    type="button"
                                    onClick={addIngredientRow}
                                    className="text-sm text-blue-600 flex items-center gap-1"
                                >
                                    <Plus className="w-4 h-4" /> Add
                                </button>
                            </div>
                            <div className="space-y-2">
                                {form.ingredients.map((row, idx) => (
                                    <div key={idx} className="flex gap-2">
                                        <select
                                            value={row.ingredient_product_id}
                                            onChange={(e) =>
                                                updateIngredient(
                                                    idx,
                                                    "ingredient_product_id",
                                                    e.target.value
                                                )
                                            }
                                            className="flex-1 border border-gray-300 rounded-lg px-3 py-2 text-sm"
                                        >
                                            <option value="">Ingredient…</option>
                                            {allProducts
                                                .filter(
                                                    (p) => p.id !== form.product_id
                                                )
                                                .map((p) => (
                                                    <option key={p.id} value={p.id}>
                                                        {p.name}
                                                        {p.is_sellable === false
                                                            ? " (stock)"
                                                            : ""}
                                                    </option>
                                                ))}
                                        </select>
                                        <input
                                            type="number"
                                            step="0.001"
                                            value={row.quantity}
                                            onChange={(e) =>
                                                updateIngredient(
                                                    idx,
                                                    "quantity",
                                                    e.target.value
                                                )
                                            }
                                            className="w-28 border border-gray-300 rounded-lg px-3 py-2 text-sm"
                                            placeholder="Qty"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => removeIngredient(idx)}
                                            className="text-red-600"
                                        >
                                            <Trash2 className="w-5 h-5" />
                                        </button>
                                    </div>
                                ))}
                                {form.ingredients.length === 0 && (
                                    <p className="text-sm text-gray-400">
                                        No ingredients yet. Add one above.
                                    </p>
                                )}
                            </div>
                            <p className="text-xs text-gray-500 mt-2">
                                For bottle ingredients, quantity is in shots (1
                                = one shot at this shop's shot size). For unit
                                ingredients, 1 = one item.
                            </p>
                        </div>
                    </div>
                </div>

                <div className="p-4 border-t border-gray-100 flex justify-between gap-2">
                    <div className="text-xs text-gray-500 self-center">
                        {isEditing
                            ? `Editing "${form.name || "recipe"}"`
                            : "Creating a new recipe"}
                    </div>
                    <div className="flex gap-2">
                        <button
                            onClick={() => {
                                resetForm();
                                onClose();
                            }}
                            className="px-4 py-2 text-sm text-gray-600"
                        >
                            Cancel
                        </button>
                        <button
                            onClick={save}
                            disabled={
                                saving ||
                                !form.category_id ||
                                !form.name.trim() ||
                                form.ingredients.length === 0
                            }
                            className="px-4 py-2 text-sm bg-blue-600 text-white rounded-lg disabled:opacity-50 flex items-center gap-2"
                        >
                            {saving && (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            )}
                            {isEditing ? "Update Recipe" : "Create Recipe"}
                        </button>
                    </div>
                </div>
            </div>

            {/* Inline category creation, same component ProductForm uses */}
            <CategoryManager
                open={showCategoryManager}
                onClose={() => setShowCategoryManager(false)}
            />
        </div>
    );
}