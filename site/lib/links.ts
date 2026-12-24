import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

const attribute = /\s(?:href|src|poster)="([^"]*)"/g;

const pagesOf = (site: string): string[] => [...new Bun.Glob("**/*.html").scanSync({ cwd: site })].sort();

const addressesOf = (html: string): string[] =>
  [...html.matchAll(attribute)].map((match) => (match[1] ?? "").replaceAll("&amp;", "&"));

const isOutside = (address: string): boolean => /^[a-z]+:/i.test(address);

// The links that leave the site, each one once.
export function outsideAddresses(site: string): string[] {
  const all = pagesOf(site).flatMap((page) => addressesOf(readFileSync(join(site, page), "utf8")));
  return [...new Set(all.filter(isOutside))].sort();
}

// The links inside a built site that lead nowhere: a missing page or file, a part of a page (`#id`)
// that does not exist, or an address from the root, which breaks under the path of the project.
export function brokenLinks(site: string): string[] {
  const broken: string[] = [];
  for (const page of pagesOf(site)) {
    const html = readFileSync(join(site, page), "utf8");
    for (const address of addressesOf(html).filter((each) => !isOutside(each))) {
      const [path = "", part = ""] = address.split("#");
      let target = path === "" ? join(site, page) : join(site, dirname(page), path);
      if (existsSync(target) && statSync(target).isDirectory()) target = join(target, "index.html");
      const found = !address.startsWith("/") && existsSync(target);
      if (!found || (part !== "" && !readFileSync(target, "utf8").includes(` id="${part}"`)))
        broken.push(`${page}: ${address}`);
    }
  }
  return broken;
}
