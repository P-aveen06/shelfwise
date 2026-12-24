import { useState } from "react";

export function useSavedChoice(storageKey, values) {
    const [chosen, setChosen] = useState(() => {
        try {
            const saved = window.localStorage.getItem(storageKey);
            return values.includes(saved) ? saved : values[0];
        } catch {
            return values[0];
        }
    });

    function choose(value) {
        if (!values.includes(value)) return;
        setChosen(value);
        try {
            window.localStorage.setItem(storageKey, value);
        } catch {
            // The in-memory choice remains available for this page session.
        }
    }

    return [chosen, choose];
}
