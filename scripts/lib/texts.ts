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

interface Piece {
  readonly node: ts.Node;
  readonly text: string;
}

// The strings an expression can show: literals and the text of templates, through ternaries,
// parentheses, `+`, `||`, `??` and the value side of `&&`. Comparisons show nothing.
function literals(node: ts.Node): Piece[] {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node))
    return [{ node, text: node.text }];
  if (ts.isTemplateExpression(node)) {
    return [
      { node, text: [node.head.text, ...node.templateSpans.map((span) => span.literal.text)].join(" ") },
    ];
  }
  if (ts.isParenthesizedExpression(node)) return literals(node.expression);
  if (ts.isConditionalExpression(node)) return [...literals(node.whenTrue), ...literals(node.whenFalse)];
  if (ts.isBinaryExpression(node)) {
    const operator = node.operatorToken.kind;
    if (operator === ts.SyntaxKind.AmpersandAmpersandToken) return literals(node.right);
    if (
      operator === ts.SyntaxKind.BarBarToken ||
      operator === ts.SyntaxKind.QuestionQuestionToken ||
      operator === ts.SyntaxKind.PlusToken
    ) {
      return [...literals(node.left), ...literals(node.right)];
    }
  }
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
        for (const piece of literals(value.expression)) add(piece.node, piece.text);
      }
      return;
    } else if (ts.isJsxExpression(node) && node.expression !== undefined && !ts.isJsxAttribute(node.parent)) {
      for (const piece of literals(node.expression)) add(piece.node, piece.text);
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
  return found;
}
