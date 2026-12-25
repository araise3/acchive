import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "flag-icons/css/flag-icons.min.css";
import "./index.css";
import App from "./App.jsx";

// What last moved the focus, for index.css: the keyboard gets a focus ring, a click or tap nothing.
// Set when focus moves, not on every key, so typing in a field that was clicked shows no ring.
let input = "mouse";
const setFocus = () => { document.documentElement.dataset.focus = input; };
setFocus();
addEventListener("pointerdown", () => { input = "mouse"; setFocus(); }, true);
addEventListener("keydown", (e) => { if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) input = "keyboard"; }, true);
addEventListener("focusin", setFocus, true);

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
