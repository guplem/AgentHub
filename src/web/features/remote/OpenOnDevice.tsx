import { useMemo, useState, type ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { Button, Card, useToast } from "../../app/ui/index.ts";
import { connectMessages } from "./connect-messages.ts";
import { qrCodeShape } from "./qr.ts";

function QrCode({ address }: { readonly address: string }): ReactNode {
  const t = useT(connectMessages);
  const shape = useMemo(() => qrCodeShape(address), [address]);
  return (
    <svg
      className="remote-qr"
      viewBox={`0 0 ${String(shape.size)} ${String(shape.size)}`}
      role="img"
      aria-label={t("qrLabel")}
      shapeRendering="crispEdges"
    >
      <rect width={shape.size} height={shape.size} fill="#ffffff" />
      <path d={shape.path} fill="#000000" />
    </svg>
  );
}

// An address in large type with a copy button, and a share button where the device has one.
export function AddressBlock({
  address,
  qr,
  quiet = false,
}: {
  readonly address: string;
  readonly qr: boolean;
  // True where another button is the main one.
  readonly quiet?: boolean;
}): ReactNode {
  const t = useT(connectMessages);
  const toast = useToast();
  const [canShare] = useState(() => typeof navigator.share === "function");
  const copy = (): void => {
    navigator.clipboard.writeText(address).then(
      () => {
        toast.show("success", t("copied"));
      },
      () => {
        toast.show("error", t("copyFailed"));
      },
    );
  };
  const share = (): void => {
    navigator.share({ title: "Agent Hub", url: address }).catch(() => undefined);
  };
  return (
    <div className="stack">
      <p className="remote-address" data-testid="address">
        {address}
      </p>
      <div className="actions remote-actions">
        <Button variant={quiet ? "secondary" : "primary"} icon="copy" onClick={copy}>
          {t("copy")}
        </Button>
        {canShare && (
          <Button icon="share" onClick={share}>
            {t("share")}
          </Button>
        )}
      </div>
      {qr && <QrCode address={address} />}
    </div>
  );
}

export function OpenOnDevice({ address }: { readonly address: string }): ReactNode {
  const t = useT(connectMessages);
  return (
    <Card>
      <div className="stack">
        <h2 className="page__heading">{t("addressTitle")}</h2>
        <p className="page__note">{t("addressText")}</p>
        <AddressBlock address={address} qr />
      </div>
    </Card>
  );
}
