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
      name: "the-engine-stays-apart-from-other-base-layers",
      severity: "error",
      from: { path: "^src/server/engine/" },
      to: { path: "^src/server/(http|state|platform)/" },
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
