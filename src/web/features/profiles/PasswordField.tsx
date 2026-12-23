import { useState, type ReactNode } from "react";
import { useT } from "../../app/i18n/index.ts";
import { Button, TextField } from "../../app/ui/index.ts";
import { messages } from "./messages.ts";

// One field, with a button that shows what the person typed: no need to type it twice.
export function PasswordField({
  value,
  onChange,
  label,
  error,
  fresh = false,
  autoFocus = false,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly label: string;
  readonly error?: string | undefined;
  // A new password, and not the one of the profile.
  readonly fresh?: boolean;
  readonly autoFocus?: boolean;
}): ReactNode {
  const t = useT(messages);
  const [shown, setShown] = useState(false);
  return (
    <div className="profile-password">
      <TextField
        label={label}
        type={shown ? "text" : "password"}
        autoComplete={fresh ? "new-password" : "current-password"}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        autoFocus={autoFocus}
        value={value}
        {...(error === undefined ? {} : { error })}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      />
      <Button
        variant="ghost"
        size="sm"
        aria-pressed={shown}
        onClick={() => {
          setShown(!shown);
        }}
      >
        {t(shown ? "hidePassword" : "showPassword")}
      </Button>
    </div>
  );
}
