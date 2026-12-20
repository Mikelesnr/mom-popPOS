import React, { useState, useEffect } from "react";

export const NumericKeypad = ({ onConfirm, terminalTheme = "dark" }) => {
    const [val, setVal] = useState("");

    const handleNumber = (n) => {
        setVal((prev) => {
            if (prev === "0" && n === "0") return prev;
            if (prev === "0" && n !== "0") return n;
            return prev + n;
        });
    };

    const handleClear = () => {
        setVal("");
    };

    const handleBackspace = () => {
        setVal((prev) => prev.slice(0, -1));
    };

    const handleConfirm = () => {
        const parsed = parseInt(val, 10);
        if (!isNaN(parsed) && parsed > 0) {
            onConfirm(parsed);
        } else if (val === "") {
            onConfirm(1);
        }
    };

    // Keyboard support for desktop / terminal physical keypads
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key >= "0" && e.key <= "9") {
                handleNumber(e.key);
            } else if (e.key === "Backspace") {
                handleBackspace();
            } else if (e.key === "Escape") {
                handleClear();
            } else if (e.key === "Enter") {
                handleConfirm();
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => window.removeEventListener("keydown", handleKeyDown);
    }, [val]);

    // Theme color mappings for buttons and input
    const themeStyles = {
        light: {
            border: "border-slate-200",
            input: "bg-slate-50 text-slate-900 border-slate-300",
            btnNum: "bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-900 border-slate-200",
            btnClear: "bg-rose-100 hover:bg-rose-200 active:bg-rose-300 text-rose-700 border-rose-200",
            btnOk: "bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white shadow-sm",
            backspace: "text-slate-400 hover:text-slate-600",
        },
        terminal: {
            border: "border-green-800/40",
            input: "bg-black text-green-400 border-green-700 font-mono",
            btnNum: "bg-zinc-950 hover:bg-green-950/40 active:bg-green-900/60 text-green-400 border-green-800/60 font-mono",
            btnClear: "bg-red-950/80 hover:bg-red-900 active:bg-red-800 text-red-400 border-red-800/50 font-mono",
            btnOk: "bg-green-600 hover:bg-green-500 active:bg-green-700 text-black font-bold font-mono",
            backspace: "text-green-500 hover:text-green-300",
        },
        retro: {
            border: "border-amber-200",
            input: "bg-orange-50/50 text-amber-950 border-amber-300",
            btnNum: "bg-amber-100 hover:bg-amber-200 active:bg-amber-300 text-amber-950 border-amber-200",
            btnClear: "bg-rose-100 hover:bg-rose-200 active:bg-rose-300 text-rose-800 border-rose-200",
            btnOk: "bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white",
            backspace: "text-amber-600 hover:text-amber-800",
        },
        emerald: {
            border: "border-emerald-700/50",
            input: "bg-emerald-950 text-emerald-100 border-emerald-600",
            btnNum: "bg-emerald-800 hover:bg-emerald-700 active:bg-emerald-600 text-emerald-50 border-emerald-700/60",
            btnClear: "bg-rose-900/80 hover:bg-rose-800 active:bg-rose-700 text-rose-100 border-rose-700/50",
            btnOk: "bg-emerald-500 hover:bg-emerald-400 active:bg-emerald-600 text-white",
            backspace: "text-emerald-400 hover:text-emerald-200",
        },
        indigo: {
            border: "border-indigo-700/50",
            input: "bg-indigo-950 text-indigo-100 border-indigo-600",
            btnNum: "bg-indigo-800 hover:bg-indigo-700 active:bg-indigo-600 text-indigo-50 border-indigo-700/60",
            btnClear: "bg-rose-900/80 hover:bg-rose-800 active:bg-rose-700 text-rose-100 border-rose-700/50",
            btnOk: "bg-indigo-500 hover:bg-indigo-400 active:bg-indigo-600 text-white",
            backspace: "text-indigo-400 hover:text-indigo-200",
        },
        dark: {
            border: "border-slate-700",
            input: "bg-slate-950 text-slate-100 border-slate-700",
            btnNum: "bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-slate-100 border-slate-700",
            btnClear: "bg-rose-950/80 hover:bg-rose-900 active:bg-rose-800 text-rose-200 border-rose-800/60",
            btnOk: "bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white shadow-md",
            backspace: "text-slate-400 hover:text-slate-200",
        },
    }[terminalTheme] || {
        border: "border-slate-700",
        input: "bg-slate-950 text-slate-100 border-slate-700",
        btnNum: "bg-slate-800 hover:bg-slate-700 active:bg-slate-600 text-slate-100 border-slate-700",
        btnClear: "bg-rose-950/80 hover:bg-rose-900 active:bg-rose-800 text-rose-200 border-rose-800/60",
        btnOk: "bg-emerald-600 hover:bg-emerald-500 active:bg-emerald-700 text-white shadow-md",
        backspace: "text-slate-400 hover:text-slate-200",
    };

    return (
        <div className={`border-t pt-4 ${themeStyles.border}`}>
            <div className="relative mb-3">
                <input
                    value={val}
                    placeholder="Enter quantity"
                    readOnly
                    className={`w-full p-3 text-center text-2xl font-bold tracking-wide border rounded-xl focus:outline-none ${themeStyles.input}`}
                />
                {val && (
                    <button
                        type="button"
                        onClick={handleBackspace}
                        className={`absolute right-3 top-1/2 -translate-y-1/2 p-1.5 transition-colors ${themeStyles.backspace}`}
                        title="Backspace"
                    >
                        ⌫
                    </button>
                )}
            </div>
            <div className="grid grid-cols-3 gap-2">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                    <button
                        key={n}
                        type="button"
                        onClick={() => handleNumber(String(n))}
                        className={`p-4 text-xl rounded-xl font-bold border transition-all active:scale-95 ${themeStyles.btnNum}`}
                    >
                        {n}
                    </button>
                ))}

                <button
                    type="button"
                    onClick={handleClear}
                    className={`p-4 text-xl rounded-xl font-bold border transition-all active:scale-95 ${themeStyles.btnClear}`}
                >
                    C
                </button>
                <button
                    type="button"
                    onClick={() => handleNumber("0")}
                    className={`p-4 text-xl rounded-xl font-bold border transition-all active:scale-95 ${themeStyles.btnNum}`}
                >
                    0
                </button>
                <button
                    type="button"
                    onClick={handleConfirm}
                    className={`p-4 text-xl rounded-xl font-bold transition-all active:scale-95 ${themeStyles.btnOk}`}
                >
                    OK
                </button>
            </div>
        </div>
    );
};
