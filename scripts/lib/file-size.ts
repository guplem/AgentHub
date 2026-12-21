export const lineLimit = 400;

const code = /\.(ts|tsx|js|cjs|css|html)$/;
const exempt = /(\.test\.ts|\.e2e\.ts)$/;

export function isChecked(path: string): boolean {
  return code.test(path) && !exempt.test(path) && !path.startsWith("docs/");
}

export function oversized(files: readonly { path: string; lines: number }[], limit: number): string[] {
  return files
    .filter((file) => file.lines > limit)
    .map((file) => `${file.path} has ${String(file.lines)} lines`);
}
