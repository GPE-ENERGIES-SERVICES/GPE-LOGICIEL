/** A failure of the software, counted until an administrator marks it as dealt with. */
export type Incident = {
  id: number;
  /** The part of the software, as its users name it. */
  area: string;
  /** The page that crashed, null for the server. */
  page: string | null;
  userName: string | null;
  detail: string;
  occurrences: number;
  firstAt: string;
  lastAt: string;
};
