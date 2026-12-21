import appleTouchIcon from "./assets/icons/apple-touch-icon.png";
import favicon32 from "./assets/icons/favicon-32.png";
import icon192 from "./assets/icons/icon-192.png";
import icon512 from "./assets/icons/icon-512.png";
import iconMaskable512 from "./assets/icons/icon-maskable-512.png";

// Files served at a fixed address, because something outside the page bundle names them: the web
// manifest lists its icons by address. The server serves each one from the file the import gives.
export const webFiles: Readonly<Record<string, string>> = {
  "/assets/icons/apple-touch-icon.png": appleTouchIcon,
  "/assets/icons/favicon-32.png": favicon32,
  "/assets/icons/icon-192.png": icon192,
  "/assets/icons/icon-512.png": icon512,
  "/assets/icons/icon-maskable-512.png": iconMaskable512,
};
