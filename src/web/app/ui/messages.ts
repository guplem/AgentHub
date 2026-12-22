import { defineMessages } from "../i18n/define.ts";

// The texts that the UI kit itself shows. Everything else comes from the feature that uses a component.
export const messages = defineMessages({
  en: {
    copied: "Copied",
    copy: "Copy",
    taskDone: "Done",
    taskTodo: "Not done",
    close: "Close",
    dismiss: "Hide this message",
    step: "Step {current} of {total}",
    loading: "Loading",
    working: "Working",
    unread: "New messages",
  },
  es: {
    copied: "Copiado",
    copy: "Copiar",
    taskDone: "Hecho",
    taskTodo: "Sin hacer",
    close: "Cerrar",
    dismiss: "Ocultar este mensaje",
    step: "Paso {current} de {total}",
    loading: "Cargando",
    working: "Trabajando",
    unread: "Mensajes nuevos",
  },
  ca: {
    copied: "Copiat",
    copy: "Copia",
    taskDone: "Fet",
    taskTodo: "Per fer",
    close: "Tanca",
    dismiss: "Amaga aquest missatge",
    step: "Pas {current} de {total}",
    loading: "S'està carregant",
    working: "Treballant",
    unread: "Missatges nous",
  },
});
