"use client";

import { formatDate } from "@/lib/format";
import { useLoader } from "@/lib/useLoader";
import { getGuideNote, saveGuideNote } from "@/services/memoirApi";

import { GuidePart, GuideText } from "./GuidePart";

/** A text GPE writes itself for the AI, without anything read again: EQUIPMENT, or the domain of a writing guide. */
export function GuideNote({ code, rows }: { code: string; rows: number }) {
  const note = useLoader(() => getGuideNote(code), `guide-note-${code}`);
  if (note.error) {
    return <p className="banner error">{note.error}</p>;
  }
  return (
    note.data && (
      <GuidePart
        fields={[{ name: "text", label: "Texte", value: note.data.text, rows, maxLength: 10000 }]}
        hint="Une liste : un titre, puis un point par ligne commençant par « - »."
        onSave={async (values) => {
          await saveGuideNote(code, values.text);
          note.reload();
        }}
      >
        {note.data.text ? <GuideText text={note.data.text} /> : <p className="muted">Rien d&apos;écrit.</p>}
        {note.data.updatedAt && (
          <p className="small muted">
            Modifié le {formatDate(note.data.updatedAt)}
            {note.data.updatedBy && ` · ${note.data.updatedBy}`}
          </p>
        )}
      </GuidePart>
    )
  );
}
