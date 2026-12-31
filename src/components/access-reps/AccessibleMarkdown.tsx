import React, { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { safeMarkdownComponents } from '../../lib/safeMarkdown';
import rehypeMath from '../../math/rehypeMath';
import { maskMath } from '../../math/segments';
import { MathSpan } from './MathFormula';
import { FlowchartViewer } from '../../features/diagrams/ReactFlowViewer';
import type { FlowchartData } from '../../types/types';

type Props = {
  content: string;
  imageDataUrl?: string | null;
  imageAlt?: string;
  flowchartData?: FlowchartData | null;
};

const AccessibleMarkdown: React.FC<Props> = ({
  content,
  imageDataUrl,
  imageAlt,
  flowchartData,
}) => {

  // Math is swapped for tokens before Markdown runs and drawn by rehypeMath afterwards.
  const masked = useMemo(() => maskMath(content), [content]);

  const figureDescription = imageAlt || '';
   return (
    <div>
      {flowchartData ? (
        <figure
          style={{ margin: '0 0 16px 0' }}
          aria-labelledby={figureDescription ? 'flowchart-caption' : undefined}
        >
          <div aria-hidden="true">
            <FlowchartViewer flowchartData={flowchartData} />
          </div>
          {figureDescription && (
            <figcaption id="flowchart-caption" style={{ marginTop: 8 }}>
              {figureDescription}
            </figcaption>
          )}
        </figure>
      ) : imageDataUrl ? (
        <figure style={{ margin: '0 0 16px 0' }}>
          <img
            src={imageDataUrl}
            alt={imageAlt || 'STEM image'}
            style={{
              width: '400px',
              height: 'auto',
              border: '1px solid black',
              borderRadius: 8,
            }}
          />
        </figure>
      ) : null}
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeMath, { math: masked.math }]]}
        components={{
          ...safeMarkdownComponents,
          // Math ($…$, $$…$$) marked by rehypeMath, drawn by MathJax.
          span: MathSpan,
          // The page already has its own h1 (the title), so the description's headings start one level down.
          h1: ({ node, ...props }) => <h2 tabIndex={-1} id="summary-heading" {...props} />,
          h2: ({ node, ...props }) => <h3 tabIndex={-1} {...props} />,
          h3: ({ node, ...props }) => <h4 tabIndex={-1} {...props} />,

          ul: ({ node, ...props }) => <ul {...props} />,
          ol: ({ node, ...props }) => <ol {...props} />,
          li: ({ node, ...props }) => <li {...props} />,

          p: ({ node, ...props }) => <p style={{ lineHeight: '1.6' }} {...props} />,
          strong: ({ node, ...props }) => <strong style={{ fontWeight: 600 }} {...props} />,
          a: ({ node, children, ...props }) => (
            <a
              {...props}
              style={{ color: '#0645ad' }}
              target="_blank"
              rel="noopener noreferrer"
            >
              {children}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ),

          table: ({ node, ...props }) => (
            <div style={{ overflowX: 'auto', margin: '16px 0' }}>
              <table
                style={{
                  borderCollapse: 'collapse',
                  width: '100%',
                }}
                {...props}
              />
            </div>
          ),

          thead: ({ node, ...props }) => <thead {...props} />,
          tbody: ({ node, ...props }) => <tbody {...props} />,
          tr: ({ node, ...props }) => <tr {...props} />,

          th: ({ node, ...props }) => (
            <th
              scope="col"
              style={{
                border: '1px solid #ccc',
                padding: '8px',
                textAlign: 'left',
                fontWeight: 700,
              }}
              {...props}
            />
          ),

          td: ({ node, ...props }) => (
            <td
              style={{
                border: '1px solid #ccc',
                padding: '8px',
                verticalAlign: 'top',
              }}
              {...props}
            />
          ),
        }}
      >
        {masked.text}
      </ReactMarkdown>
    </div>
  );
};

export default AccessibleMarkdown;