import type { Plugin } from "unified";
import type { Root, Text, Link } from "mdast";
import { visit } from "unist-util-visit";
import { slugify } from "@/lib/slug";

// Convert [[Title]] wikilinks into mdast Link nodes pointing to /<slug>.
// TODO(impl): resolve slug via vault index; for now slugify the title.
export const wikilinkPlugin: Plugin<[], Root> = () => (tree) => {
  visit(tree, "text", (node: Text, index, parent) => {
    if (!parent || index === undefined) return;
    const matches = Array.from(node.value.matchAll(/\[\[([^\]]+)\]\]/g));
    if (matches.length === 0) return;

    const parts: Array<Text | Link> = [];
    let last = 0;
    for (const m of matches) {
      const start = m.index ?? 0;
      if (start > last) {
        parts.push({ type: "text", value: node.value.slice(last, start) });
      }
      const title = m[1];
      const slug = slugify(title);
      parts.push({
        type: "link",
        url: `/${slug}`,
        children: [{ type: "text", value: title }],
      });
      last = start + m[0].length;
    }
    if (last < node.value.length) {
      parts.push({ type: "text", value: node.value.slice(last) });
    }

    parent.children.splice(index, 1, ...parts);
  });
};
