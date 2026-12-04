'use client';

import type { ReactNode } from 'react';

type Block =
  | { type: 'code'; lang: string; content: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'p'; text: string };

/**
 * Parse inline markdown tokens: **bold**, `code`, and *italic* without raw syntax leaking.
 */
function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const tokenRe = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let idx = 0;

  while ((match = tokenRe.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={`${keyPrefix}_b_${idx++}`} className="font-semibold text-[var(--ink)]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={`${keyPrefix}_c_${idx++}`}
          className="rounded-md bg-black/[0.06] px-1.5 py-0.5 font-mono text-[12.5px] text-[var(--ink)]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      nodes.push(
        <em key={`${keyPrefix}_i_${idx++}`} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    } else {
      nodes.push(token);
    }

    lastIndex = tokenRe.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

function parsePlainLines(segment: string): Block[] {
  const lines = segment.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line) {
      i += 1;
      continue;
    }

    // Bullet list (- item, * item, • item)
    if (/^(?:[-*•])\s+(.+)$/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].trim().match(/^(?:[-*•])\s+(.+)$/);
        if (!m) break;
        items.push(m[1].trim());
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Numbered list (1. item)
    if (/^\d+\.\s+(.+)$/.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = lines[i].trim().match(/^\d+\.\s+(.+)$/);
        if (!m) break;
        items.push(m[1].trim());
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Heading lines (### Title -> bold paragraph)
    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      blocks.push({ type: 'p', text: `**${headingMatch[1].trim()}**` });
      i += 1;
      continue;
    }

    // Regular paragraph (group adjacent plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i].trim();
      if (
        !cur ||
        /^(?:[-*•])\s+/.test(cur) ||
        /^\d+\.\s+/.test(cur) ||
        /^#{1,4}\s+/.test(cur)
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    if (paraLines.length > 0) {
      blocks.push({ type: 'p', text: paraLines.join(' ') });
    }
  }

  return blocks;
}

function parseBlocks(content: string): Block[] {
  const blocks: Block[] = [];
  const fenceRe = /```([a-zA-Z0-9_-]*)?[ \t]*\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRe.exec(content)) !== null) {
    if (match.index > lastIndex) {
      blocks.push(...parsePlainLines(content.slice(lastIndex, match.index)));
    }
    const lang = (match[1] ?? '').trim();
    const code = (match[2] ?? '').trim();
    if (code) {
      blocks.push({ type: 'code', lang, content: code });
    }
    lastIndex = fenceRe.lastIndex;
  }

  if (lastIndex < content.length) {
    blocks.push(...parsePlainLines(content.slice(lastIndex)));
  }

  return blocks;
}

export function FormattedChatText({ content }: { content: string }) {
  const blocks = parseBlocks(content);
  if (blocks.length === 0) return null;

  return (
    <div className="space-y-2 text-[14px] leading-relaxed text-[var(--ink)]">
      {blocks.map((block, bIdx) => {
        if (block.type === 'code') {
          return (
            <pre
              key={`blk_${bIdx}`}
              className="overflow-x-auto rounded-xl bg-[#0e1311] px-3 py-2 font-mono text-[12.5px] leading-relaxed text-[#e6f0ec]"
            >
              <code>{block.content}</code>
            </pre>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul key={`blk_${bIdx}`} className="space-y-1.5">
              {block.items.map((item, iIdx) => (
                <li key={`ul_${bIdx}_${iIdx}`} className="flex items-start gap-2">
                  <span
                    aria-hidden="true"
                    className="mt-[8px] h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--brand)]"
                  />
                  <span className="min-w-0 flex-1">{renderInline(item, `ul_${bIdx}_${iIdx}`)}</span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol key={`blk_${bIdx}`} className="space-y-1.5">
              {block.items.map((item, iIdx) => (
                <li key={`ol_${bIdx}_${iIdx}`} className="flex items-start gap-2">
                  <span className="tnum mt-[1px] shrink-0 font-mono text-[12px] font-semibold text-[var(--brand)]">
                    {iIdx + 1}.
                  </span>
                  <span className="min-w-0 flex-1">{renderInline(item, `ol_${bIdx}_${iIdx}`)}</span>
                </li>
              ))}
            </ol>
          );
        }

        return <p key={`blk_${bIdx}`}>{renderInline(block.text, `p_${bIdx}`)}</p>;
      })}
    </div>
  );
}
