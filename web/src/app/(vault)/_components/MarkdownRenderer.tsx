"use client";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { wikilinkPlugin } from "@/lib/markdown";

export function MarkdownRenderer({ content }: { content: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm, wikilinkPlugin]}
      components={{
        // TODO(impl): code blocks via shiki, custom link component for [[wikilinks]]
      }}
    >
      {content}
    </ReactMarkdown>
  );
}
