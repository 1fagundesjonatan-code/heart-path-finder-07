import {
  Children,
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  type ComponentPropsWithoutRef,
  type ReactNode,
} from "react";
import Markdown, { type Components, type ExtraProps } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";
import { slugify } from "../parse-legal-doc";

type HastNode = NonNullable<ExtraProps["node"]>;
type HastChild = HastNode["children"][number];

const TableHeadersContext = createContext<readonly string[]>([]);

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

function hastText(node: HastChild): string {
  if (node.type === "text") return node.value;
  if (node.type === "element") return node.children.map(hastText).join("");
  return "";
}

function findElements(node: HastNode, tagName: string): HastNode[] {
  return node.children.flatMap((child) => {
    if (child.type !== "element") return [];
    return child.tagName === tagName ? [child] : findElements(child, tagName);
  });
}

function tableHeaders(table: HastNode | undefined): string[] {
  const headRow = table ? findElements(table, "thead")[0] : undefined;
  const firstRow = headRow ? findElements(headRow, "tr")[0] : undefined;
  return firstRow ? findElements(firstRow, "th").map((cell) => hastText(cell).trim()) : [];
}

const linkClass =
  "focus-ring rounded-sm font-medium underline decoration-primary decoration-2 underline-offset-4 transition-colors hover:text-foreground";

type CellProps = ComponentPropsWithoutRef<"td"> & ExtraProps & { label?: string };

// Cada célula leva o nome da coluna no celular, onde a tabela vira uma lista de cartões.
function Cell({ children, label }: CellProps) {
  return (
    <td className="block break-words py-1.5 text-[15px] leading-[1.6] first:pt-0 last:pb-0 md:table-cell md:border-b md:px-3 md:py-3 md:align-top md:first:pt-3 md:last:pb-3">
      {label ? (
        <span className="mb-0.5 block text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground md:hidden">
          {label}
        </span>
      ) : null}
      {children}
    </td>
  );
}

const components: Components = {
  h2: ({ children }) => (
    <h2
      id={slugify(textOf(children))}
      className="mt-14 scroll-mt-24 border-t border-border pt-8 text-balance text-2xl font-medium tracking-[-0.02em] md:text-[1.7rem]"
    >
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3
      id={slugify(textOf(children))}
      className="mt-10 scroll-mt-24 text-balance text-lg font-medium tracking-[-0.01em] md:text-xl"
    >
      {children}
    </h3>
  ),
  p: ({ children }) => <p className="mt-4 text-pretty text-[17px] leading-[1.7]">{children}</p>,
  ul: ({ children }) => (
    <ul className="mt-4 list-disc space-y-2 pl-6 text-[17px] leading-[1.7] marker:text-foreground/40">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="mt-4 list-decimal space-y-2 pl-6 text-[17px] leading-[1.7] marker:text-foreground/50">
      {children}
    </ol>
  ),
  li: ({ children }) => <li className="pl-1 [&>ul]:mt-2">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  a: ({ href, children }) => {
    const isExternal = href?.startsWith("http") ?? false;
    return (
      <a
        href={href}
        className={linkClass}
        {...(isExternal ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {children}
        {isExternal ? <span className="sr-only"> (abre em nova aba)</span> : null}
      </a>
    );
  },
  code: ({ children }) => (
    <code className="break-words rounded-md bg-secondary px-1.5 py-0.5 text-[0.88em]">
      {children}
    </code>
  ),
  blockquote: ({ children }) => (
    <blockquote
      role="note"
      className="mt-6 rounded-r-xl border-l-4 border-primary bg-secondary px-5 py-1 pb-4 [&>p]:mt-3 [&>p]:text-[16px]"
    >
      {children}
    </blockquote>
  ),
  table: ({ node, children }) => (
    <TableHeadersContext.Provider value={tableHeaders(node)}>
      <table className="mt-6 block w-full border-collapse md:table">{children}</table>
    </TableHeadersContext.Provider>
  ),
  thead: ({ children }) => <thead className="hidden md:table-header-group">{children}</thead>,
  tbody: ({ children }) => <tbody className="block md:table-row-group">{children}</tbody>,
  tr: function Row({ node, children }) {
    const headers = useContext(TableHeadersContext);
    const isHeaderRow = node?.children.some(
      (child) => child.type === "element" && child.tagName === "th",
    );
    const cells = Children.toArray(children);
    let columnIndex = 0;
    return (
      <tr
        className={cn(
          "block",
          isHeaderRow
            ? "md:table-row"
            : "mb-3 rounded-xl border border-border p-4 md:mb-0 md:table-row md:rounded-none md:border-0 md:p-0",
        )}
      >
        {isHeaderRow
          ? cells
          : cells.map((cell) => {
              if (!isValidElement<{ label?: string }>(cell)) return cell;
              const label = headers[columnIndex];
              columnIndex += 1;
              return cloneElement(cell, { label });
            })}
      </tr>
    );
  },
  th: ({ children }) => (
    <th
      scope="col"
      className="border-b px-3 py-2 text-left text-xs font-medium uppercase tracking-[0.12em] text-muted-foreground"
    >
      {children}
    </th>
  ),
  td: Cell,
};

export function LegalMarkdown({ source }: { source: string }) {
  return (
    <Markdown remarkPlugins={[remarkGfm]} components={components}>
      {source}
    </Markdown>
  );
}
