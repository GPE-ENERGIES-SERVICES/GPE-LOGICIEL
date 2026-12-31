/** One cell of a row, as the phone layout shows it. */
export type CellCard = { label: string; title: boolean; wide: boolean; empty: boolean };

/** Columns that number a row rather than name it. */
const NUMBERING = /^(n°|réf\.?|)$/i;
/** Longer than this, a value takes the whole width of its card. */
const SHORT = 24;

/**
 * A row of a table as a card: the cell that names it as its title, the others
 * under the name of their column, those that say nothing left out.
 */
export function rowCard(headers: string[], cells: { text: string; span: number; controls: boolean }[]): CellCard[] {
  let column = 0;
  const labels = cells.map((cell) => {
    const label = headers[column] ?? "";
    column += cell.span;
    return label;
  });
  const empty = cells.map((cell) => !cell.controls && /^[—-]?$/.test(cell.text));
  const named = labels.findIndex((label, index) => !empty[index] && (cells[index].span > 1 || !NUMBERING.test(label)));
  const title = named >= 0 ? named : empty.indexOf(false);
  return cells.map((cell, index) => ({
    label: index === title || cell.span > 1 ? "" : labels[index],
    title: index === title,
    wide: index === title || cell.controls || cell.text.length > SHORT,
    empty: empty[index],
  }));
}
