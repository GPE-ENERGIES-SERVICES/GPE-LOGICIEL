/** What the notice says beyond the summary, as published; empty lists when it does not say. */
export type NoticeDetails = {
  contacts: {
    role: string;
    name: string | null;
    person: string | null;
    address: string | null;
    phone: string | null;
    email: string | null;
    website: string | null;
  }[];
  visit: { required: boolean; text: string } | null;
  /** `lots` empty: the whole consultation. */
  criteria: {
    lots: string[];
    items: { label: string; detail: string | null; weight: string | null }[];
    text: string | null;
  }[];
  facts: { label: string; lots: string[]; text: string }[];
  /** What each lot covers, by lot number. */
  lotContents: Record<string, string>;
};
