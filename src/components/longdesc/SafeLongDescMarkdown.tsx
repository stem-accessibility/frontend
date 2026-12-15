import { useMemo } from "react";
import MDEditor from "@uiw/react-md-editor";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import { safeMarkdownComponents } from "../../lib/safeMarkdown";
import rehypeMath from "../../math/rehypeMath";
import { maskMath } from "../../math/segments";
import { MathSpan } from "../access-reps/MathFormula";

// MDEditor adds each heading anchor as <a aria-hidden="true" tabindex="-1">. The default schema strips
// aria-hidden, which would leave an empty link that screen readers announce on every heading.
const schema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    a: [...(defaultSchema.attributes?.a ?? []), "ariaHidden"],
  },
};

const components = { ...safeMarkdownComponents, span: MathSpan };

/**
 * Renders a long description written by someone else. MDEditor.Markdown passes raw HTML through
 * (it runs rehype-raw), so this adds rehype-sanitize, which removes script and event-handler
 * attributes and javascript: links, and shows Markdown images as their alt text.
 *
 * Math ($…$, $$…$$) is drawn as on the Summary view: it is swapped for tokens before Markdown
 * runs, and rehypeMath turns the tokens into formulas after rehype-sanitize, so sanitizing does
 * not strip the formula's data attributes. MDEditor runs these plugins after its own.
 */
export default function SafeLongDescMarkdown({ source }: { source: string }) {
  const masked = useMemo(() => maskMath(source), [source]);
  return (
    <MDEditor.Markdown
      source={masked.text}
      rehypePlugins={[[rehypeSanitize, schema], [rehypeMath, { math: masked.math }]]}
      components={components}
    />
  );
}
