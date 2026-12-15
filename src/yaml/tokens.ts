/**
 * The YAML syntax tree (the `yaml` package's CST) as one list of leaf tokens in source order. The lint rules ask
 * questions about neighbouring source tokens ("is this plain scalar followed by a comment on its line?"), and the
 * CST hangs such neighbours on different branches: a trailing comment may sit in a scalar's `end`, an item's `sep`
 * or the next item's `start`. Flattened, every rule reads the same simple sequence, wherever the parser put a token.
 */
import type { CST } from "yaml";

/** A token that holds source text: its CST type, where it starts, and its exact source. */
export interface Leaf {
  readonly type: string;
  readonly offset: number;
  readonly source: string;
}

/** Every leaf token of the given CST tokens, in source order. */
export function leaves(tokens: Iterable<CST.Token>): Leaf[] {
  const out: Leaf[] = [];
  for (const token of tokens) collect(token, out);
  return out;
}

function collect(token: CST.Token | null | undefined, out: Leaf[]): void {
  if (token === null || token === undefined) return;
  switch (token.type) {
    case "document":
      collectAll(token.start, out);
      collect(token.value, out);
      collectAll(token.end, out);
      return;
    case "block-map":
    case "block-seq":
      for (const item of token.items) collectItem(item, out);
      return;
    case "flow-collection":
      collect(token.start, out);
      for (const item of token.items) collectItem(item, out);
      collectAll(token.end, out);
      return;
    case "block-scalar": {
      // The header (`|`, `>`, chomping and indentation indicators, a comment) comes first; the body starts after it.
      collectAll(token.props, out);
      const last = token.props.at(-1);
      const bodyOffset =
        last !== undefined && "source" in last
          ? last.offset + last.source.length
          : token.offset;
      out.push({ type: token.type, offset: bodyOffset, source: token.source });
      return;
    }
    case "alias":
    case "scalar":
    case "single-quoted-scalar":
    case "double-quoted-scalar":
    case "doc-end":
      out.push({
        type: token.type,
        offset: token.offset,
        source: token.source,
      });
      collectAll(token.end, out);
      return;
    default:
      out.push({
        type: token.type,
        offset: token.offset,
        source: token.source,
      });
  }
}

function collectItem(item: CST.CollectionItem, out: Leaf[]): void {
  collectAll(item.start, out);
  collect(item.key, out);
  collectAll(item.sep, out);
  collect(item.value, out);
}

function collectAll(
  tokens: readonly CST.Token[] | undefined,
  out: Leaf[],
): void {
  for (const token of tokens ?? []) collect(token, out);
}
