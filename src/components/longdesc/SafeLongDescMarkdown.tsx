import MDEditor from "@uiw/react-md-editor";
import rehypeSanitize, { defaultSchema } from "rehype-sanitize";
import { safeMarkdownComponents } from "../../lib/safeMarkdown";

// MDEditor adds each heading anchor as <a aria-hidden="true" tabindex="-1">. The default schema strips
// aria-hidden, which would leave an empty link that screen readers announce on every heading.
const schema = {
  ...defaultSchema,
  attributes: {
    ...defaultSchema.attributes,
    a: [...(defaultSchema.attributes?.a ?? []), "ariaHidden"],
  },
};

/**
 * Renders a long description written by someone else. MDEditor.Markdown passes raw HTML through
 * (it runs rehype-raw), so this adds rehype-sanitize, which removes script and event-handler
 * attributes and javascript: links, and shows Markdown images as their alt text.
 */
export default function SafeLongDescMarkdown({ source }: { source: string }) {
  return (
    <MDEditor.Markdown
      source={source}
      rehypePlugins={[[rehypeSanitize, schema]]}
      components={safeMarkdownComponents}
    />
  );
}
