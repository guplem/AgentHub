// A script that the server embeds as text, imported `with { type: "text" }`, such as the tray script.
declare module "*.css" {
  const text: string;
  export default text;
}

// A file that the server gives as it is, imported `with { type: "file" }`: its path.
declare module "*.woff2" {
  const path: string;
  export default path;
}

declare module "*.icns" {
  const path: string;
  export default path;
}

declare module "*.jxa" {
  const text: string;
  export default text;
}

declare module "*.ps1" {
  const text: string;
  export default text;
}

declare module "*.md" {
  const text: string;
  export default text;
}
