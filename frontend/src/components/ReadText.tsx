/** A text typed or read on several lines: one point per line, without the dashes it was written with. */
export function ReadText({ text }: { text: string }) {
  const lines = text
    .split("\n")
    .map((line) => line.replace(/^\s*[-•]\s+/, "").trim())
    .filter(Boolean);
  if (lines.length < 2) {
    return lines[0] ?? null;
  }
  return (
    <ul className="read-list">
      {lines.map((line, index) => (
        <li key={index}>{line}</li>
      ))}
    </ul>
  );
}
