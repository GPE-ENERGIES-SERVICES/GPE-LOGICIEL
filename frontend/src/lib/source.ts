/** The PDF opened at the page cited, the quote marked in yellow when its text is found there. */
export function sourceHref(documentId: number, page: number | null, quote: string | null): string {
  const marked = page !== null && quote ? `?${new URLSearchParams({ page: String(page), quote })}` : "";
  return `/api/documents/${documentId}/pdf${marked}#page=${page ?? 1}`;
}
