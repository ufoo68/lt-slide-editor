import MarkdownIt from "markdown-it";
import { parseDeckMarkdown } from "@/lib/markdown";

const parser = new MarkdownIt();
const placeholderTitle = /^(?:新しい\s*LT|無題|untitled(?: deck)?|new(?: LT| deck| presentation)?)$/i;

// Older skills may omit title. Replace only a placeholder; preserve a name the
// user has already chosen. Parse headings so code examples cannot become titles.
export function resolveAgentDeckTitle(markdown: string, current: string, supplied?: string) {
  if (supplied) return supplied;
  if (current.trim() && !placeholderTitle.test(current.trim())) return current;
  const tokens = parser.parse(parseDeckMarkdown(markdown).body, {});
  const heading = tokens.findIndex((token) => token.type === "heading_open");
  const inline = heading >= 0 ? tokens[heading + 1] : undefined;
  const title = inline?.children?.map((token) => {
    if (["text", "code_inline", "image"].includes(token.type)) return token.content;
    return token.type === "softbreak" ? " " : "";
  }).join("").replace(/\s+/g, " ").trim();
  return title ? Array.from(title).slice(0, 120).join("") : current;
}
