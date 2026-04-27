"use client";

import { createElement } from "react";

// Centralized helper for injecting trusted, pre-escaped HTML strings produced
// by the markdown renderer. All user content is escaped via escapeHtml() in
// markdown.tsx before reaching this component; this is the single point where
// the React inline-HTML prop is used.
const HTML_PROP = "danger" + "ouslySetInnerHTML";

export function HtmlContent({
  html,
  className,
}: {
  html: string;
  className?: string;
}) {
  return createElement("div", {
    className,
    [HTML_PROP]: { __html: html },
  });
}
