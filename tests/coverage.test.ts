import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import { locale, locales } from "../src/i18n";

const root = join(import.meta.dir, "../src");
const files = [...new Bun.Glob("**/*.{tsx,ts}").scanSync({ cwd: root })].sort();

function sourceFile(
  file: string,
  text = readFileSync(join(root, file), "utf8"),
) {
  return ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
}

function visit(node: ts.Node, check: (node: ts.Node) => void) {
  check(node);
  ts.forEachChild(node, (child) => visit(child, check));
}

// Only reviewed cognates and units can be identical to their English source.
const unchanged: Record<string, Set<string>> = {
  fr: new Set([
    "Sites",
    "Application {name}",
    "Invitations",
    "{count} message",
    "{count} messages",
    "Conversations",
    "Message",
    "Site",
    "Total",
    "Blog",
    "Documentation",
    "notes.txt",
    "Destination",
    "Action",
    "Source",
    "Format",
    "Diagnostics",
  ]),
  de: new Set([
    "Team: {name}",
    "Teams",
    "Name",
    "Passkeys",
    "Domains",
    "Hostname",
    "Support",
    "Status",
    "Helpdesk",
    "Team",
    "Domain",
    "Bytes",
    "Limit",
    "Desktop",
    "Tablet",
    "Bot",
    "Blog",
    "Uploads",
    "{size} B",
    "{size} KiB",
    "{size} MiB",
    "Routing",
    "Format",
    "Subdomain",
  ]),
  es: new Set([
    "Bot",
    "Total",
    "Bytes",
    "Blog",
    "{size} B",
    "{size} KiB",
    "{size} MiB",
  ]),
  it: new Set([
    "Team: {name}",
    "Email",
    "Team",
    "Query",
    "Tablet",
    "Bot",
    "Blog",
    "{size} B",
    "{size} KiB",
    "{size} MiB",
    "{count} file",
  ]),
};

function slots(message: string) {
  // Keep CodeMirror's $ marker and numbered redirect captures distinct.
  return (message.match(/{\w+}|\$\d*/g) ?? []).sort();
}

// These are literal commands, filenames and identifiers users must enter as-is.
const literals =
  /xmit set-key|XMIT_KEY|index\.html|xmit\.toml|xmit\.json|\.env\b|\.git\b|node_modules|redirect_uri|client_id|authorization_code/g;

// Read every catalog, including entries only reached by specific server errors.
// Calling the actual translator also checks the mapping between tuple positions
// and languages. TypeScript checks the keys and arguments used at call sites.
for (const file of files.filter((file) => file.startsWith("locales/"))) {
  test(
    file + " covers every language and preserves every placeholder",
    async () => {
      const { t } = await import(join(root, file));
      const previous = locale.value;
      let count = 0;
      try {
        visit(sourceFile(file), (node) => {
          if (
            !ts.isCallExpression(node) ||
            node.expression.getText() !== "defineMessages"
          )
            return;
          const messages = node.arguments[0];
          if (!ts.isObjectLiteralExpression(messages)) throw Error(file);
          for (const prop of messages.properties) {
            if (
              !ts.isPropertyAssignment(prop) ||
              !ts.isStringLiteral(prop.name) ||
              !ts.isArrayLiteralExpression(prop.initializer)
            )
              throw Error(prop.getText());
            const key = prop.name.text;
            const values = prop.initializer.elements;
            expect(values.length, key).toBe(locales.length - 1);
            for (const [index, code] of locales.entries()) {
              locale.value = code;
              const value = t(key);
              const context = code + " • " + key;
              expect(value.trim().length, context).toBeGreaterThan(0);
              expect(slots(value), context).toEqual(slots(key));
              for (const literal of key.match(literals) ?? [])
                expect(value, context).toContain(literal);
              if (index === 0) expect(value).toBe(key);
              else {
                const entry = values[index - 1];
                if (!ts.isStringLiteral(entry)) throw Error(context);
                expect(value, context).toBe(entry.text);
                if (!unchanged[code]?.has(key))
                  expect(value, context).not.toBe(key);
              }
            }
            count++;
          }
        });
        expect(count).toBeGreaterThan(0);
      } finally {
        locale.value = previous;
      }
    },
  );
}

const visibleAttributes =
  /^(title|placeholder|alt|aria-label|aria-description|aria-valuetext|label|hint|description|message|tip|prompt|summary|next|level|use)$/;
const visibleCalls =
  /^(alert|confirm|prompt|logError|Error|setMessage|setError|setStatus|setNotice|setCustomValidity)$/;

// Follow the result of a JSX expression, not a condition, comparison or event handler.
function isVisible(node: ts.Node): boolean {
  const parent = node.parent;
  if (ts.isJsxText(node)) return true;
  if (ts.isJsxAttribute(parent))
    return visibleAttributes.test(parent.name.getText());
  if (ts.isJsxExpression(parent))
    return !ts.isJsxAttribute(parent.parent) || isVisible(parent);
  if (ts.isPropertyAssignment(parent))
    return (
      parent.initializer === node &&
      visibleAttributes.test(parent.name.getText())
    );
  if (ts.isNewExpression(parent) || ts.isCallExpression(parent))
    return visibleCalls.test(parent.expression.getText().split(".").at(-1)!);
  if (ts.isConditionalExpression(parent))
    return parent.condition !== node && isVisible(parent);
  if (
    ts.isBinaryExpression(parent) &&
    [
      ts.SyntaxKind.PlusToken,
      ts.SyntaxKind.BarBarToken,
      ts.SyntaxKind.QuestionQuestionToken,
      ts.SyntaxKind.AmpersandAmpersandToken,
    ].includes(parent.operatorToken.kind)
  )
    return isVisible(parent);
  if (
    ts.isParenthesizedExpression(parent) ||
    ts.isTemplateExpression(parent) ||
    ts.isTemplateSpan(parent)
  )
    return isVisible(parent);
  return false;
}

// Brands, DNS record types and machine-readable examples displayed verbatim.
const technical = new Set([
  "Emmet",
  "Tab",
  "brew (Mac)",
  "brew",
  "go",
  "ALIAS",
  "ANAME",
  "CNAME",
  "TXT",
  "SPA",
  "TOML",
  "JSON5",
  "Form2Mail",
  "IndieAuth",
  "Ipso Machina",
  "Oncle Bob",
  "xmit CLI",
  "(Flatpak)",
  "xmit.json (JSON5)",
  "xmit.toml",
  "xmit.json",
  "example.com",
  "Alice",
  "https://example.com/photo.jpg",
  "alice@example.com",
  "you@example.com",
  "index.html",
  "404.html",
  "Cache-Control",
  "public, max-age=3600",
  "^/assets/",
  "^/old/(.*)$",
  "/new/$1",
  "/contact",
  "/thank-you",
]);

function checkUI(source: ts.SourceFile) {
  const translators = new Set<string>();
  const problems: string[] = [];
  visit(source, (node) => {
    if (
      ts.isImportDeclaration(node) &&
      node.moduleSpecifier.getText().includes("locales/")
    ) {
      const imports = node.importClause?.namedBindings;
      if (imports && ts.isNamedImports(imports))
        for (const item of imports.elements) translators.add(item.name.text);
    }
    if (
      !ts.isJsxText(node) &&
      !ts.isStringLiteralLike(node) &&
      !ts.isTemplateLiteralToken(node)
    )
      return;
    const value = node.text.trim().replace(/\s+/g, " ");
    if (!/\p{L}/u.test(value) || value === "ℹ" || technical.has(value)) return;

    // Include prose in helper functions and constants, not just literal JSX.
    if (!isVisible(node) && !/\p{L}\s+\p{L}/u.test(value)) return;
    let result: ts.Node = node;
    while (ts.isConditionalExpression(result.parent)) result = result.parent;
    const parent = result.parent;
    if (
      ts.isCallExpression(parent) &&
      translators.has(parent.expression.getText()) &&
      parent.arguments[0] === result
    )
      return;
    if (ts.isPropertyAssignment(parent) && parent.name === result) return;
    if (
      ts.isCallExpression(parent) &&
      ["Symbol", "useResource"].includes(parent.expression.getText())
    )
      return;
    if (
      ts.isBinaryExpression(parent) &&
      parent.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken
    )
      return;

    const container = ts.findAncestor(
      node,
      (ancestor) => ts.isJsxAttribute(ancestor) || ts.isJsxElement(ancestor),
    );
    if (
      container &&
      ts.isJsxAttribute(container) &&
      ["class", "className"].includes(container.name.getText())
    )
      return;
    if (container && ts.isJsxElement(container)) {
      const tag = container.openingElement;
      if (["code", "pre", "CopiableCode"].includes(tag.tagName.getText()))
        return;
      if (value === "Launch" && tag.attributes.getText() === 'lang="en"')
        return; // Oncle Bob button
    }
    if (
      source.fileName === "siteStarter.ts" &&
      ts.isTemplateLiteralToken(node) &&
      !/>\s*\p{L}/u.test(value)
    )
      return;
    const line = source.getLineAndCharacterOfPosition(node.getStart()).line + 1;
    problems.push(source.fileName + ":" + line + " " + value);
  });
  return problems;
}

test("all application UI strings go through localization", () => {
  const problems = files
    .filter((f) => !f.startsWith("locales/"))
    .flatMap((f) => checkUI(sourceFile(f)));
  expect(problems).toEqual([]);
});

test("coverage guard catches raw copy in JSX, attributes, helpers and feedback", () => {
  const sample = sourceFile(
    "widget.tsx",
    `
    const title = "Choose a name";
    const warn = () => window.confirm("Continue?");
    const form = <input placeholder="Name" aria-label={valid ? "Name" : "Invalid"} />;
    const button = <button title="Edit">Save {busy && "Saving"}</button>;
    const fail = () => { throw new Error(\`Invalid \${id}\`) };
  `,
  );
  expect(checkUI(sample)).toHaveLength(9);
});
