// A script that the server embeds as text, imported `with { type: "text" }`, such as the tray script.
declare module "*.ps1" {
  const text: string;
  export default text;
}
