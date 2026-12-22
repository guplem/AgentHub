/* The layer rules. `bun run arch` fails on any break. */
module.exports = {
  forbidden: [
    {
      name: "shared-imports-nothing-of-ours",
      severity: "error",
      from: { path: "^src/shared/" },
      to: { path: "^src/(server|web)/" },
    },
    {
      name: "web-never-imports-server",
      severity: "error",
      from: { path: "^src/web/" },
      to: { path: "^src/server/" },
    },
    {
      name: "only-main-imports-web",
      severity: "error",
      from: { path: "^src/server/", pathNot: "^src/server/main\\.ts$" },
      to: { path: "^src/web/" },
    },
    {
      name: "server-base-layers-import-no-feature",
      severity: "error",
      from: { path: "^src/server/(engine|http|state|platform)/" },
      to: { path: "^src/server/(features|cli)/|^src/server/(services|app|main)\\.ts$" },
    },
    {
      name: "the-engine-stays-apart-from-http-and-state",
      severity: "error",
      from: { path: "^src/server/engine/" },
      to: { path: "^src/server/(http|state)/" },
    },
    {
      name: "only-app-imports-the-engine-adapters",
      severity: "error",
      from: { path: "^src/", pathNot: "^src/server/app\\.ts$" },
      to: { path: "^src/server/engine/adapters\\.ts$" },
    },
    {
      name: "only-app-imports-the-server-registry",
      severity: "error",
      from: { path: "^src/", pathNot: "^src/server/app\\.ts$" },
      to: { path: "^src/server/features/index\\.ts$" },
    },
    {
      name: "only-the-cli-imports-the-command-registry",
      severity: "error",
      from: { path: "^src/", pathNot: "^src/server/cli/index\\.ts$" },
      to: { path: "^src/server/cli/commands/index\\.ts$" },
    },
    {
      name: "features-never-import-the-wiring",
      severity: "error",
      from: { path: "^src/server/features/" },
      to: { path: "^src/server/cli/|^src/server/(app|main)\\.ts$" },
    },
    {
      name: "server-features-meet-through-their-index",
      severity: "error",
      from: { path: "^src/server/features/([^/]+)/" },
      to: { path: "^src/server/features/(?!$1/)[^/]+/(?!index\\.ts$)" },
    },
    {
      name: "web-app-never-imports-features",
      severity: "error",
      from: { path: "^src/web/app/" },
      to: { path: "^src/web/features/" },
    },
    {
      name: "web-features-meet-through-their-index",
      severity: "error",
      from: { path: "^src/web/features/([^/]+)/" },
      to: { path: "^src/web/features/(?!$1/)[^/]+/(?!index\\.tsx$)" },
    },
    {
      name: "only-the-web-entry-imports-the-web-registry",
      severity: "error",
      from: { path: "^src/web/", pathNot: "^src/web/main\\.tsx$" },
      to: { path: "^src/web/features/index\\.ts$" },
    },
    {
      name: "the-app-never-imports-the-site",
      severity: "error",
      from: { path: "^src/" },
      to: { path: "^site/" },
    },
    {
      // The site may use the languages, the fonts and the tokens of the app, and nothing that runs in it.
      name: "the-site-uses-only-the-languages-of-the-app",
      severity: "error",
      from: { path: "^site/" },
      to: { path: "^src/", pathNot: "^src/web/app/i18n/(define|language)\\.ts$" },
    },
    {
      // The build uses React. The script that a visitor loads never does.
      name: "the-site-script-stays-small",
      severity: "error",
      from: { path: "^site/client/" },
      to: { path: "^site/(?!client/)|^src/|node_modules" },
    },
    {
      name: "no-circular",
      severity: "error",
      from: {},
      to: { circular: true },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "\\.(css|svg|html|png|ico|woff2|webmanifest)$" },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: "tsconfig.json" },
  },
};
