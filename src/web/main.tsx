import { createRoot } from "react-dom/client";
import { App } from "./app/App.tsx";
import { applyStoredTheme } from "./app/preferences.tsx";
import "./app/styles/fonts.css";
import "./app/styles/tokens.css";
import "./app/styles/base.css";
import "./app/ui/styles/index.css";
import "./app/styles/shell.css";
import * as registry from "./features/index.ts";

applyStoredTheme();
const root = document.getElementById("root");
if (root !== null) createRoot(root).render(<App features={Object.values(registry)} />);
