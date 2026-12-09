(function () {
    "use strict";

    const $ = id => document.getElementById(id);

    const jsonInput = $("jsonInput");
    const goOutput = $("goOutput");

    const rootName = $("rootName");
    const packageName = $("packageName");

    const convertBtn = $("convertBtn");
    const sampleBtn = $("sampleBtn");
    const clearBtn = $("clearBtn");
    const copyBtn = $("copyBtn");
    const downloadBtn = $("downloadBtn");
    const themeToggle = $("themeToggle");

    const autoConvert = $("autoConvert");

    const jsonStatus = $("jsonStatus");
    const jsonStats = $("jsonStats");
    const goStatus = $("goStatus");
    const goStats = $("goStats");

    const jsonLines = $("jsonLines");
    const goLines = $("goLines");

    const errorBox = $("errorBox");
    const errorMessage = $("errorMessage");

    let conversionTimer = null;

    // Sample JSON.
    const SAMPLE_JSON = {
        id: 101,
        name: "John Doe",
        email: "john@example.com",
        active: true,
        age: 28,
        address: {
            street: "123 Main Street",
            city: "Mumbai",
            country: "India",
            postalCode: "400001"
        },
        skills: [
            "Go",
            "JavaScript",
            "Python"
        ],
        company: {
            name: "Example Technologies",
            website: "https://example.com "
        },
        metadata: {
            verified: true,
            score: 98.5
        }
    };

    // ======================================
    // ERROR HANDLING
    // ======================================

    function showError(message) {
        errorMessage.textContent = message;
        errorBox.hidden = false;

        jsonStatus.textContent = "Invalid JSON";
        jsonStatus.style.color = "var(--danger)";
    }

    function hideError() {
        errorBox.hidden = true;
        jsonStatus.style.color = "";
    }

    // ======================================
    // LINE NUMBERS
    // ======================================

    function updateLineNumbers(text, element) {
        const count = Math.max(
            1,
            text.split("\n").length
        );

        element.textContent = Array.from(
            { length: count },
            (_, index) => index + 1
        ).join("\n");
    }

    function syncLineNumbers(editor, numbers) {
        numbers.scrollTop = editor.scrollTop;
    }

    // ======================================
    // STATISTICS
    // ======================================

    function updateInputStats() {
        const value = jsonInput.value;

        jsonStats.textContent =
            value.length.toLocaleString() + " characters";

        updateLineNumbers(value, jsonLines);
    }

    function updateOutputStats() {
        const value = goOutput.value;

        const count = value
            ? value.split("\n").length
            : 0;

        goStats.textContent = count + " lines";

        updateLineNumbers(value, goLines);
    }

    // ======================================
    // MAIN CONVERSION
    // ======================================

    function convertJSON() {
        const source = jsonInput.value.trim();

        hideError();

        if (!source) {
            goOutput.value = "";
            jsonStatus.textContent = "Waiting for JSON";
            goStatus.textContent = "Waiting for JSON";
            updateOutputStats();
            return;
        }

        try {
            const parsed = JSON.parse(source);

            if (
                parsed === null ||
                Array.isArray(parsed) ||
                typeof parsed !== "object"
            ) {
                throw new Error(
                    "Top-level JSON must be an object."
                );
            }

            const schema = JSONToGo.inferNode(parsed);

            const result = JSONToGo.generateGo(
                schema,
                {
                    rootName: rootName.value || "Root",
                    packageName: packageName.value || "main"
                }
            );

            goOutput.value = result.code;

            jsonStatus.textContent = "Valid JSON";
            jsonStatus.style.color = "var(--success)";

            goStatus.textContent = "Generated successfully";

            updateInputStats();
            updateOutputStats();

        } catch (error) {
            goOutput.value = "";
            goStatus.textContent = "Conversion failed";

            updateOutputStats();

            showError(error.message);
        }
    }

    // ======================================
    // AUTO CONVERT
    // ======================================

    function scheduleConversion() {
        updateInputStats();

        if (!autoConvert.checked) return;

        clearTimeout(conversionTimer);

        conversionTimer = setTimeout(() => {
            convertJSON();
        }, 250);
    }

    // ======================================
    // SAMPLE JSON
    // ======================================

    function loadSample() {
        jsonInput.value = JSON.stringify(
            SAMPLE_JSON,
            null,
            2
        );

        updateInputStats();
        convertJSON();
    }

    // ======================================
    // CLEAR
    // ======================================

    function clearEditors() {
        jsonInput.value = "";
        goOutput.value = "";

        hideError();

        jsonStatus.textContent = "Ready";
        goStatus.textContent = "Waiting for JSON";

        updateInputStats();
        updateOutputStats();

        jsonInput.focus();
    }

    // ======================================
    // COPY OUTPUT
    // ======================================

    async function copyOutput() {
        const code = goOutput.value;

        if (!code) {
            showError("There is no generated Go code to copy.");
            return;
        }

        try {
            if (navigator.clipboard && window.isSecureContext) {
                await navigator.clipboard.writeText(code);
            } else {
                const temporary = document.createElement("textarea");

                temporary.value = code;
                temporary.style.position = "fixed";
                temporary.style.opacity = "0";

                document.body.appendChild(temporary);

                temporary.select();

                const copied = document.execCommand("copy");

                temporary.remove();

                if (!copied) {
                    throw new Error("Clipboard copy failed.");
                }
            }

            copyBtn.textContent = "Copied!";

            setTimeout(() => {
                copyBtn.textContent = "Copy";
            }, 1500);

        } catch (error) {
            showError(
                "Unable to copy automatically. Please select and copy the code."
            );
        }
    }

    // ======================================
    // DOWNLOAD GO FILE
    // ======================================

    function downloadOutput() {
        const code = goOutput.value;

        if (!code) {
            showError("There is no generated Go code to download.");
            return;
        }

        const blob = new Blob(
            [code],
            { type: "text/plain;charset=utf-8" }
        );

        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");

        link.href = url;
        link.download = "generated.go";

        document.body.appendChild(link);
        link.click();
        link.remove();

        URL.revokeObjectURL(url);
    }

    // ======================================
    // THEME SWITCHER
    // ======================================

    function setTheme(theme) {
        document.body.dataset.theme = theme;

        themeToggle.textContent =
            theme === "dark" ? "☀" : "☾";

        themeToggle.title =
            theme === "dark"
                ? "Switch to light theme"
                : "Switch to dark theme";

        document.querySelector(
            'meta[name="theme-color"]'
        ).content = theme === "dark"
                ? "#111827"
                : "#f3f5f9";
    }

    function toggleTheme() {
        const current = document.body.dataset.theme;

        setTheme(current === "dark" ? "light" : "dark");
    }

    // ======================================
    // EVENT LISTENERS
    // ======================================

    jsonInput.addEventListener(
        "input",
        scheduleConversion
    );

    jsonInput.addEventListener("scroll", () => {
        syncLineNumbers(jsonInput, jsonLines);
    });

    goOutput.addEventListener("scroll", () => {
        syncLineNumbers(goOutput, goLines);
    });

    rootName.addEventListener("input", scheduleConversion);
    packageName.addEventListener("input", scheduleConversion);

    convertBtn.addEventListener("click", convertJSON);

    sampleBtn.addEventListener("click", loadSample);

    clearBtn.addEventListener("click", clearEditors);

    copyBtn.addEventListener("click", copyOutput);

    downloadBtn.addEventListener("click", downloadOutput);

    themeToggle.addEventListener("click", toggleTheme);

    autoConvert.addEventListener("change", () => {
        if (autoConvert.checked) {
            convertJSON();
        }
    });

    // Ctrl + Enter to generate.
    document.addEventListener("keydown", event => {
        if (
            (event.ctrlKey || event.metaKey) &&
            event.key === "Enter"
        ) {
            event.preventDefault();
            convertJSON();
        }
    });

    // ======================================
    // INITIALIZATION
    // ======================================

    setTheme("dark");

    updateInputStats();
    updateOutputStats();

    loadSample();

})();
