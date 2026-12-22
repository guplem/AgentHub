import { expect, test } from "bun:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Toggle } from "../../../../../src/web/app/ui/Toggle.tsx";

const render = (checked: boolean): string =>
  renderToStaticMarkup(createElement(Toggle, { checked, onChange: () => undefined, label: "Example" }));

test("a switch that is on shows a check in its knob", () => {
  const html = render(true);
  expect(html).toContain('aria-checked="true"');
  expect(html).toMatch(/class="ui-toggle__thumb"><svg[^>]*lucide-check[^>]*aria-hidden="true"/);
  expect(html).not.toContain("lucide-x");
});

test("a switch that is off shows a cross in its knob", () => {
  const html = render(false);
  expect(html).toContain('aria-checked="false"');
  expect(html).toMatch(/class="ui-toggle__thumb"><svg[^>]*lucide-x[^>]*aria-hidden="true"/);
  expect(html).not.toContain("lucide-check");
});
