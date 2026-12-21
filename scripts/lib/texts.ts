import ts from "typescript";

// Attributes whose value a person reads or hears.
const textAttributes = new Set([
  "aria-label",
  "aria-description",
  "aria-valuetext",
  "aria-placeholder",
  "aria-roledescription",
  "title",
  "placeholder",
  "alt",
  "label",
  "text",
  "description",
  "heading",
  "message",
  "hint",
  "caption",
]);

const letter = /\p{L}/u;

export interface LooseText {
  readonly file: string;
  readonly line: number;
  readonly text: string;
}

// The literal strings an expression can give: through ternaries, `&&`, `||`, `??` and parentheses.
function literals(node: ts.Node): ts.StringLiteralLike[] {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return [node];
  if (ts.isParenthesizedExpression(node)) return literals(node.expression);
  if (ts.isConditionalExpression(node)) return [...literals(node.whenTrue), ...literals(node.whenFalse)];
  if (ts.isBinaryExpression(node)) return [...literals(node.left), ...literals(node.right)];
  return [];
}

// Finds texts that a person would read but that come from no catalogue: JSX text with letters,
// and literal strings in text attributes or in JSX braces.
export function findLooseTexts(file: string, source: string): LooseText[] {
  const sourceFile = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const found: LooseText[] = [];
  const add = (node: ts.Node, text: string): void => {
    const trimmed = text.trim().replace(/\s+/g, " ");
    if (!letter.test(trimmed)) return;
    const line = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
    found.push({ file, line, text: trimmed });
  };
  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) add(node, node.text);
    else if (ts.isJsxAttribute(node) && textAttributes.has(node.name.getText(sourceFile))) {
      const value = node.initializer;
      if (value !== undefined && ts.isStringLiteral(value)) add(value, value.text);
      else if (value !== undefined && ts.isJsxExpression(value) && value.expression !== undefined) {
        for (const literal of literals(value.expression)) add(literal, literal.text);
      }
      return;
    } else if (ts.isJsxExpression(node) && node.expression !== undefined && !ts.isJsxAttribute(node.parent)) {
      for (const literal of literals(node.expression)) add(literal, literal.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}
