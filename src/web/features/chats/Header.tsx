import { useEffect, useRef, useState, type ReactNode, type SyntheticEvent } from "react";
import { directId } from "../../../shared/agents.ts";
import { useT } from "../../app/i18n/index.ts";
import { Link, useRouter } from "../../app/router.tsx";
import { Button, Dialog, Icon, TextField, useToast } from "../../app/ui/index.ts";
import { chatActions } from "./data.ts";
import { drafts, emptyDraft } from "./drafts.ts";
import { messages } from "./messages.ts";
import { chatPath } from "./paths.ts";

// The title of a chat, with the way back to the list on a phone, and the buttons that rename and
// delete it. A new chat has no buttons yet.
export function RoomHeader({
  agentId,
  chat,
}: {
  readonly agentId: string;
  readonly chat: { readonly id: string; readonly title: string } | null;
}): ReactNode {
  const t = useT(messages);
  const toast = useToast();
  const { navigate } = useRouter();
  const [open, setOpen] = useState<"rename" | "delete" | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (open === "rename") field.current?.select();
  }, [open]);
  const close = (): void => {
    setOpen(null);
  };
  const run = (work: Promise<unknown>, after: () => void): void => {
    setBusy(true);
    work
      .then(after, () => {
        toast.show("error", t("actionError"));
      })
      .finally(() => {
        setBusy(false);
      });
  };
  const rename = (event: SyntheticEvent): void => {
    event.preventDefault();
    if (chat !== null && name.trim() !== "" && !busy) run(chatActions.rename(chat.id, name), close);
  };
  const remove = (): void => {
    if (chat === null || busy) return;
    run(chatActions.remove(chat.id), () => {
      drafts().keep(chat.id, emptyDraft);
      close();
      navigate(chatPath(agentId), { replace: true });
    });
  };
  return (
    <header className="chats-header">
      <Link to={chatPath(agentId)} className="chats-header__back press" aria-label={t("back")}>
        <Icon name="chevron-left" />
      </Link>
      <h2 className="chats-header__title">{chat === null ? t("newChat") : chat.title}</h2>
      {chat !== null && (
        <>
          <Button
            iconOnly
            size="sm"
            variant="ghost"
            icon="pencil"
            label={t("rename")}
            onClick={() => {
              setName(chat.title);
              setOpen("rename");
            }}
          />
          <Button
            iconOnly
            size="sm"
            variant="ghost"
            icon="trash"
            label={t("delete")}
            onClick={() => {
              setOpen("delete");
            }}
          />
        </>
      )}
      <Dialog
        open={open === "rename"}
        onClose={close}
        title={t("renameTitle")}
        actions={
          <>
            <Button variant="ghost" onClick={close}>
              {t("cancel")}
            </Button>
            <Button variant="primary" busy={busy} disabled={name.trim() === ""} onClick={rename}>
              {t("save")}
            </Button>
          </>
        }
      >
        <form onSubmit={rename}>
          <TextField
            ref={field}
            label={t("name")}
            value={name}
            maxLength={120}
            onChange={(event) => {
              setName(event.target.value);
            }}
          />
        </form>
      </Dialog>
      <Dialog
        open={open === "delete"}
        onClose={close}
        title={t("deleteTitle")}
        actions={
          <>
            <Button variant="ghost" onClick={close}>
              {t("cancel")}
            </Button>
            <Button variant="danger" busy={busy} onClick={remove}>
              {t("delete")}
            </Button>
          </>
        }
      >
        <p>{t(agentId === directId ? "directDelete" : "deleteText")}</p>
      </Dialog>
    </header>
  );
}
