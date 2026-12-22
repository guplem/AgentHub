import { useEffect, useState, type ReactNode } from "react";
import { isLocalPage } from "../../app/connection.ts";
import { useT } from "../../app/i18n/index.ts";
import { Button, Choice } from "../../app/ui/index.ts";
import { platformOf, type Platform } from "./phone.ts";
import { phoneMessages } from "./phone-messages.ts";
import { isStandalone } from "./use-service-worker.ts";

interface InstallPrompt extends Event {
  prompt: () => Promise<void>;
}

// A short help to add Agent Hub to the home screen, different on iPhone and Android. Where the
// browser offers its own install (Chrome on Android), a button starts it.
export function InstallHelp(): ReactNode {
  const t = useT(phoneMessages);
  const detected = platformOf(navigator.userAgent, navigator.maxTouchPoints);
  const [platform, setPlatform] = useState<Exclude<Platform, "other">>(
    detected === "iphone" ? "iphone" : "android",
  );
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed] = useState(isStandalone);
  useEffect(() => {
    const keep = (event: Event): void => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    window.addEventListener("beforeinstallprompt", keep);
    return () => {
      window.removeEventListener("beforeinstallprompt", keep);
    };
  }, []);
  // On the computer itself, these are the steps for a phone, so nothing installs here.
  const here = !isLocalPage(location.hostname);
  if (here && installed) return <p>{t("installed")}</p>;
  const steps =
    platform === "iphone"
      ? [t("iphoneSafari"), t("iphoneShare"), t("iphoneAdd"), t("openIcon")]
      : [t("androidChrome"), t("androidMenu"), t("androidAdd"), t("openIcon")];
  return (
    <div className="stack">
      <p className="page__note">{t("installText")}</p>
      {here && prompt !== null && (
        <div className="actions remote-actions">
          <Button
            variant="primary"
            icon="plus"
            onClick={() => {
              void prompt.prompt();
              setPrompt(null);
            }}
          >
            {t("installButton")}
          </Button>
        </div>
      )}
      {here && prompt !== null && <p>{t("installOr")}</p>}
      {detected === "other" && (
        <Choice
          label={t("installFor")}
          items={[
            { id: "iphone", label: t("iphone") },
            { id: "android", label: t("android") },
          ]}
          value={platform}
          onChange={(id) => {
            setPlatform(id === "iphone" ? "iphone" : "android");
          }}
        />
      )}
      <ol className="remote-steps">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      {platform === "iphone" && <p className="page__note">{t("iphonePushNote")}</p>}
    </div>
  );
}
