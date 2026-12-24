import { useState, type ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { FolderPickerDialog } from "../../app/folders/FolderPickerDialog.tsx";
import { Button, Dialog, Select, TextField, Toggle, useToast } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";
import { Section, columnStyle, rowStyle } from "./Section.tsx";

export function Buttons(): ReactNode {
  const t = useT(messages);
  return (
    <Section title={t("buttons")}>
      <div style={rowStyle}>
        <Button variant="primary">{t("primary")}</Button>
        <Button variant="secondary">{t("secondary")}</Button>
        <Button variant="ghost">{t("ghost")}</Button>
        <Button variant="danger">{t("danger")}</Button>
      </div>
      <div style={rowStyle}>
        <Button variant="primary" size="sm">
          {t("small")}
        </Button>
        <Button variant="secondary" size="sm">
          {t("small")}
        </Button>
        <Button variant="ghost" size="sm">
          {t("small")}
        </Button>
        <Button variant="danger" size="sm">
          {t("small")}
        </Button>
      </div>
      <div style={rowStyle}>
        <Button variant="primary" icon="plus">
          {t("withIcon")}
        </Button>
        <Button variant="secondary" icon="share">
          {t("withIcon")}
        </Button>
        <Button variant="primary" busy>
          {t("busy")}
        </Button>
        <Button variant="secondary" disabled>
          {t("disabled")}
        </Button>
      </div>
      <div style={rowStyle}>
        <Button variant="primary" agentColor="blue" icon="message">
          {t("agentButton")}
        </Button>
        <Button variant="primary" agentColor="orange" icon="message">
          {t("agentButton")}
        </Button>
        <Button iconOnly variant="primary" icon="arrow-right" label={t("send")} />
        <Button iconOnly variant="secondary" icon="settings" label={t("fields")} />
        <Button iconOnly variant="ghost" size="sm" icon="trash" label={t("danger")} />
      </div>
    </Section>
  );
}

export function Fields(): ReactNode {
  const t = useT(messages);
  const [on, setOn] = useState(true);
  const [off, setOff] = useState(false);
  const [day, setDay] = useState("mon");
  return (
    <>
      <Section title={t("fields")}>
        <div style={columnStyle}>
          <TextField label={t("fieldName")} hint={t("fieldHint")} placeholder={t("fieldPlaceholder")} />
          <TextField label={t("fieldName")} error={t("fieldError")} defaultValue="" />
          <TextField multiline label={t("fieldAbout")} hint={t("fieldHint")} />
        </div>
        <div style={rowStyle}>
          <Select
            label={t("fieldDay")}
            items={[
              { id: "mon", label: t("monday") },
              { id: "tue", label: t("tuesday") },
              { id: "wed", label: t("wednesday") },
            ]}
            value={day}
            onChange={setDay}
          />
        </div>
      </Section>
      <Section title={t("toggles")}>
        <div style={columnStyle}>
          <Toggle checked={on} onChange={setOn} label={t("toggleOn")} description={t("toggleOnText")} />
          <Toggle checked={off} onChange={setOff} label={t("toggleOff")} />
          <Toggle checked={false} onChange={setOff} label={t("toggleDisabled")} disabled />
          <Toggle checked onChange={setOn} label={t("toggleDisabledOn")} disabled />
        </div>
      </Section>
    </>
  );
}

export function Overlays(): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const close = (): void => {
    setOpen(false);
  };
  return (
    <>
      <Section title={t("dialogs")}>
        <div style={rowStyle}>
          <Button
            icon="folder-open"
            onClick={() => {
              setOpen(true);
            }}
          >
            {t("openDialog")}
          </Button>
        </div>
        <Dialog
          open={open}
          title={t("dialogTitle")}
          onClose={close}
          actions={
            <>
              <Button variant="secondary" onClick={close}>
                {t("cancel")}
              </Button>
              <Button
                variant="danger"
                icon="trash"
                onClick={() => {
                  // Shows how an error looks above an open dialog.
                  toast.show("error", t("toastErrorText"));
                }}
              >
                {t("danger")}
              </Button>
            </>
          }
        >
          {t("dialogText")}
        </Dialog>
      </Section>
      <Section title={t("toasts")}>
        <div style={rowStyle}>
          <Button
            icon="info"
            onClick={() => {
              toast.show("info", t("toastInfoText"));
            }}
          >
            {t("toastInfo")}
          </Button>
          <Button
            icon="check-circle"
            onClick={() => {
              toast.show("success", t("toastSuccessText"));
            }}
          >
            {t("toastSuccess")}
          </Button>
          <Button
            icon="warning"
            onClick={() => {
              toast.show("error", t("toastErrorText"));
            }}
          >
            {t("toastError")}
          </Button>
        </div>
      </Section>
    </>
  );
}

export function FolderPicking(): ReactNode {
  const t = useT(messages);
  const [open, setOpen] = useState(false);
  const [path, setPath] = useState<string | null>(null);
  return (
    <Section title={t("folderPicker")}>
      <div style={columnStyle}>
        <div style={rowStyle}>
          <Button
            icon="folder-open"
            onClick={() => {
              setOpen(true);
            }}
          >
            {t("pickFolder")}
          </Button>
        </div>
        <p style={{ margin: 0, color: "var(--muted)", overflowWrap: "anywhere" }}>
          {path === null ? t("pickedNone") : t("pickedFolder", { path })}
        </p>
      </div>
      <FolderPickerDialog
        open={open}
        start={path}
        onClose={() => {
          setOpen(false);
        }}
        onPick={(picked) => {
          setPath(picked);
          setOpen(false);
        }}
      />
    </Section>
  );
}
