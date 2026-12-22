import { useMemo, useState, type ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { Button, Card, useToast, type ButtonSize } from "../../app/ui/index.ts";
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

// Copies an address, or shares it where the device can.
function AddressActions({
  address,
  size = "md",
}: {
  readonly address: string;
  readonly size?: ButtonSize;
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
    <div className="actions remote-actions">
      <Button size={size} icon="copy" onClick={copy}>
        {t("copy")}
      </Button>
      {canShare && (
        <Button size={size} icon="share" onClick={share}>
          {t("share")}
        </Button>
      )}
    </div>
  );
}

// An address in one small line, with its buttons.
export function SmallAddress({ address }: { readonly address: string }): ReactNode {
  return (
    <div className="remote-small">
      <p className="remote-small__address" data-testid="address">
        {address}
      </p>
      <AddressActions address={address} size="sm" />
    </div>
  );
}

// An address in large type, with the code to scan.
export function AddressBlock({ address }: { readonly address: string }): ReactNode {
  return (
    <div className="stack">
      <p className="remote-address" data-testid="address">
        {address}
      </p>
      <AddressActions address={address} />
      <QrCode address={address} />
    </div>
  );
}

// The way in from another device: short steps at the left, the code to scan at the right, and the
// address small below, for a device with no camera. On a phone, one column.
export function OpenOnDevice({
  address,
  children,
}: {
  readonly address: string;
  // The steps, where the person is at the computer.
  readonly children?: ReactNode;
}): ReactNode {
  const t = useT(connectMessages);
  return (
    <Card>
      <div className="remote-open">
        <div className="remote-open__steps">
          {children ?? (
            <>
              <h2 className="page__heading">{t("addressTitle")}</h2>
              <p>{t("addressText")}</p>
            </>
          )}
        </div>
        <QrCode address={address} />
        <SmallAddress address={address} />
      </div>
    </Card>
  );
}
