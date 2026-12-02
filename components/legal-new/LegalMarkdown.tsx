import { Fragment, type ReactNode } from "react";

// Minimal markdown renderer for the legal documents in ./content. It covers
// only the subset those files use, so legal text can be edited as plain
// markdown without adding a markdown dependency:
//   - `# Title` (skipped; the page hero already renders the title)
//   - `## Heading` (numbered headings like "1. FOO" get id="section-1")
//   - a paragraph that is only `**bold**` (rendered as an h3 subheading)
//   - paragraphs, `- ` bullet lists, `1. ` numbered lists, `|` tables
//   - inline `**bold**`, bare URLs and email addresses (auto-linked)
//   - two trailing spaces for a line break (postal addresses)
// Numbered list items link to the matching numbered heading, which turns the
// table of contents into in-page links.

type Block =
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "p"; lines: string[] }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: { n: number; text: string }[] }
  | { type: "table"; header: string[]; rows: string[][] };

const SECTION_NUMBER = /^(\d+)\.\s/;
const ORDERED_ITEM = /^(\d+)\.\s+(.*)$/;
const BOLD_ONLY = /^\*\*([^*]+)\*\*$/;

/** Splits a `| a | b |` row into trimmed cells. */
function splitRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
}

/** Parses the markdown subset described above into blocks. */
function parse(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (trimmed === "") {
      i++;
      continue;
    }
    if (trimmed.startsWith("# ")) {
      i++;
      continue;
    }
    if (trimmed.startsWith("## ")) {
      blocks.push({ type: "h2", text: trimmed.slice(3).trim() });
      i++;
      continue;
    }
    if (trimmed.startsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i]);
        i++;
      }
      const [header, , ...rows] = tableLines.map(splitRow);
      blocks.push({ type: "table", header, rows });
      continue;
    }
    if (trimmed.startsWith("- ")) {
      const items: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("- ")) {
        items.push(lines[i].trim().slice(2));
        i++;
      }
      blocks.push({ type: "ul", items });
      continue;
    }
    if (ORDERED_ITEM.test(trimmed)) {
      const items: { n: number; text: string }[] = [];
      let match: RegExpMatchArray | null;
      while (i < lines.length && (match = lines[i].trim().match(ORDERED_ITEM))) {
        items.push({ n: Number(match[1]), text: match[2] });
        i++;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Paragraph: consecutive non-blank lines that start no other block.
    const paragraph: string[] = [];
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        next === "" ||
        next.startsWith("#") ||
        next.startsWith("|") ||
        next.startsWith("- ") ||
        (paragraph.length > 0 && ORDERED_ITEM.test(next))
      ) {
        break;
      }
      paragraph.push(lines[i]);
      i++;
    }
    const bold = paragraph.length === 1 && paragraph[0].trim().match(BOLD_ONLY);
    if (bold) {
      blocks.push({ type: "h3", text: bold[1] });
    } else {
      blocks.push({ type: "p", lines: paragraph });
    }
  }

  return blocks;
}

/** Turns "1. WHAT WE COLLECT" into "section-1"; other headings get a slug. */
function headingId(text: string): string {
  const numbered = text.match(SECTION_NUMBER);
  if (numbered) return `section-${numbered[1]}`;
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// URLs (trailing sentence punctuation excluded) and email addresses.
const LINKABLE = /(https?:\/\/[^\s)]+[^\s).,;:]|[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;

/** Auto-links URLs and email addresses in a run of plain text. */
function linkify(text: string, keyPrefix: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  for (const match of text.matchAll(LINKABLE)) {
    const value = match[0];
    const start = match.index ?? 0;
    if (start > last) out.push(text.slice(last, start));
    const isEmail = !value.startsWith("http");
    out.push(
      <a
        key={`${keyPrefix}-${start}`}
        href={isEmail ? `mailto:${value}` : value}
        {...(isEmail ? {} : { target: "_blank", rel: "noopener noreferrer" })}
      >
        {value}
      </a>
    );
    last = start + value.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** Renders inline `**bold**` and auto-links. */
function inline(text: string, keyPrefix: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*)/g).flatMap((part, index): ReactNode[] => {
    const key = `${keyPrefix}-${index}`;
    const bold = part.match(BOLD_ONLY);
    if (bold) return [<strong key={key}>{linkify(bold[1], key)}</strong>];
    return linkify(part, key);
  });
}

/**
 * Renders a legal markdown document (see the supported subset at the top of
 * this file) as semantic HTML for the `.legal-prose` reading card.
 * @param {{ markdown: string }} props The document source.
 * @returns {JSX.Element} The rendered document.
 */
export default function LegalMarkdown({ markdown }: { markdown: string }) {
  const blocks = parse(markdown);
  const sectionIds = new Set(
    blocks.flatMap((block) => (block.type === "h2" ? [headingId(block.text)] : []))
  );

  return (
    <>
      {blocks.map((block, index) => {
        const key = `b${index}`;
        switch (block.type) {
          case "h2":
            return (
              <h2 key={key} id={headingId(block.text)}>
                {block.text}
              </h2>
            );
          case "h3":
            return <h3 key={key}>{inline(block.text, key)}</h3>;
          case "p": {
            const isUpdated = block.lines[0].startsWith("Last updated");
            return (
              <p key={key} className={isUpdated ? "legal-updated" : undefined}>
                {block.lines.map((line, lineIndex) => (
                  <Fragment key={`${key}-${lineIndex}`}>
                    {lineIndex > 0 ? (block.lines[lineIndex - 1].endsWith("  ") ? <br /> : " ") : null}
                    {inline(line.trim(), `${key}-${lineIndex}`)}
                  </Fragment>
                ))}
              </p>
            );
          }
          case "ul":
            return (
              <ul key={key}>
                {block.items.map((item, itemIndex) => (
                  <li key={`${key}-${itemIndex}`}>{inline(item, `${key}-${itemIndex}`)}</li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={key} start={block.items[0]?.n}>
                {block.items.map((item) => {
                  const target = `section-${item.n}`;
                  return (
                    <li key={`${key}-${item.n}`}>
                      {sectionIds.has(target) ? (
                        <a href={`#${target}`}>{item.text}</a>
                      ) : (
                        inline(item.text, `${key}-${item.n}`)
                      )}
                    </li>
                  );
                })}
              </ol>
            );
          case "table":
            return (
              <div key={key} className="legal-table-wrap">
                <table>
                  <thead>
                    <tr>
                      {block.header.map((cell, cellIndex) => (
                        <th key={`${key}-h${cellIndex}`} scope="col">
                          {cell}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rowIndex) => (
                      <tr key={`${key}-r${rowIndex}`}>
                        {row.map((cell, cellIndex) => (
                          <td key={`${key}-r${rowIndex}-${cellIndex}`}>
                            {inline(cell, `${key}-r${rowIndex}-${cellIndex}`)}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
        }
      })}
    </>
  );
}
