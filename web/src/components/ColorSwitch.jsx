import { useLayoutEffect, useState } from "react";

const choices = [
    { value: "light", label: "Light" },
    { value: "dark", label: "Dark" },
    { value: "auto", label: "Auto" },
];

function readColors() {
    try {
        const saved = window.localStorage.getItem("shelfwise.colors");
        return choices.some((choice) => choice.value === saved) ? saved : "auto";
    } catch {
        return "auto";
    }
}

export default function ColorSwitch() {
    const [colors, setColors] = useState(readColors);

    useLayoutEffect(() => {
        document.documentElement.dataset.colors = colors;
    }, [colors]);

    function chooseColors(value) {
        setColors(value);
        try {
            window.localStorage.setItem("shelfwise.colors", value);
        } catch {
            // Keep the in-memory selection usable when storage is unavailable.
        }
    }

    return (
        <fieldset className="color-switch">
            <legend>Colors</legend>
            {choices.map((choice) => (
                <label key={choice.value}>
                    <input
                        type="radio"
                        name="colors"
                        value={choice.value}
                        checked={colors === choice.value}
                        onChange={() => chooseColors(choice.value)}
                    />
                    {choice.label}
                </label>
            ))}
        </fieldset>
    );
}
