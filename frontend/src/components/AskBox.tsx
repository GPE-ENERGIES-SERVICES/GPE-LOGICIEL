"use client";

import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";

import { Icon } from "@/components/Icon";
import { understand, understood, type Question } from "@/lib/ask";
import { readAskBox, subscribeAskBox } from "@/lib/askBox";
import { answer, type AnswerPart } from "@/services/askApi";

const EXAMPLES = [
  "Qu'est-ce qu'on doit rendre cette semaine ?",
  "Quels AO finissent bientôt et on n'a rien décidé ?",
  "Qu'est-ce qu'il manque pour nos réponses en cours ?",
  "Quels chiffrages ne sont pas finis ?",
  "Quoi de neuf depuis hier en photovoltaïque ?",
  "Nos attestations sont à jour ?",
];

type Exchange = { id: number; text: string; question: Question; parts: AnswerPart[] | null; error: string | null };

function Reply({ exchange }: { exchange: Exchange }) {
  const { question, parts, error } = exchange;
  const labels = understood(question);
  if (error) {
    return <p className="error">{error}</p>;
  }
  if (!parts) {
    return <p className="muted">Recherche…</p>;
  }
  return (
    <>
      {labels.length > 0 && <p className="ask-understood">J&apos;ai compris : {labels.join(" · ")}</p>}
      {parts.map((part) => (
        <div key={part.text} className="ask-part">
          <p>{part.text}</p>
          {part.rows.length > 0 && (
            <ul>
              {part.rows.map((row) => (
                <li key={row.key}>
                  <Link href={row.href}>{row.title}</Link>
                  <span className="small muted">{row.detail}</span>
                </li>
              ))}
            </ul>
          )}
          {part.more && <Link href={part.more.href}>{part.more.label}</Link>}
        </div>
      ))}
    </>
  );
}

/** Questions typed in plain words, answered from the lists of the software: no AI, nothing leaves the server. */
export function AskBox() {
  const shown = useSyncExternalStore(subscribeAskBox, readAskBox, () => false);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [exchanges, setExchanges] = useState<Exchange[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const launcher = useRef<HTMLButtonElement>(null);
  const last = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (open) {
      input.current?.focus();
    }
  }, [open]);

  // The question stays in view above its answer.
  useEffect(() => {
    last.current?.scrollIntoView({ block: "nearest" });
  }, [exchanges]);

  if (!shown) {
    return null;
  }

  const close = () => {
    setOpen(false);
    requestAnimationFrame(() => launcher.current?.focus());
  };

  const ask = async (asked: string) => {
    const question = understand(asked, new Date(), exchanges.at(-1)?.question ?? null);
    const id = (exchanges.at(-1)?.id ?? 0) + 1;
    setText("");
    setExchanges((before) => [...before, { id, text: asked, question, parts: null, error: null }]);
    const result = await answer(question).then(
      (parts) => ({ parts, error: null }),
      (err: unknown) => ({ parts: null, error: err instanceof Error ? err.message : "La recherche n'a pas abouti." }),
    );
    setExchanges((before) => before.map((exchange) => (exchange.id === id ? { ...exchange, ...result } : exchange)));
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (text.trim()) {
      void ask(text.trim());
    }
  };

  if (!open) {
    return (
      <button ref={launcher} type="button" className="ask-launcher" onClick={() => setOpen(true)}>
        <Icon name="chat" />
        <span className="ask-launcher-label">Poser une question</span>
      </button>
    );
  }
  return (
    <section
      className="ask-box"
      role="dialog"
      aria-label="Poser une question"
      onKeyDown={(event) => event.key === "Escape" && close()}
    >
      <header>
        <strong>Poser une question</strong>
        {exchanges.length > 0 && (
          <button type="button" className="link-button" onClick={() => setExchanges([])}>
            Effacer
          </button>
        )}
        <button type="button" className="icon-button" aria-label="Fermer" onClick={close}>
          <Icon name="close" />
        </button>
      </header>
      <div className="ask-exchanges">
        {exchanges.length === 0 && (
          <div className="ask-examples">
            <p className="muted">Cherche dans les AO, les prix, les chiffrages, les mémoires et l&apos;aide. Par exemple :</p>
            {EXAMPLES.map((example) => (
              <button key={example} type="button" className="filter-chip" onClick={() => void ask(example)}>
                {example}
              </button>
            ))}
          </div>
        )}
        <ul aria-live="polite">
          {exchanges.map((exchange, index) => (
            <li key={exchange.id} ref={index === exchanges.length - 1 ? last : undefined}>
              <p className="ask-question">{exchange.text}</p>
              <Reply exchange={exchange} />
            </li>
          ))}
        </ul>
      </div>
      <form onSubmit={submit}>
        <input
          ref={input}
          value={text}
          maxLength={200}
          onChange={(event) => setText(event.target.value)}
          placeholder="Votre question…"
          aria-label="Votre question"
        />
        <button type="submit" className="primary" disabled={!text.trim()}>
          Envoyer
        </button>
      </form>
    </section>
  );
}
