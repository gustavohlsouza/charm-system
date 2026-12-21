import { createRoot } from "react-dom/client";
import { RouterProvider } from "@tanstack/react-router";
import { getRouter } from "../src/router";
import { AndroidRuntime } from "../src/native/android-runtime";
import { Route as rootRoute } from "../src/routes/__root";
import "../src/styles.css";
import "./native.css";

const root = document.getElementById("root");
if (!root) throw new Error("Elemento raiz não encontrado.");

// The web shell owns the document during SSR. The native entry already has one.
delete rootRoute.options.shellComponent;

createRoot(root).render(
  <>
    <AndroidRuntime />
    <RouterProvider router={getRouter()} />
  </>,
);
