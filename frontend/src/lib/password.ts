/** The rule of the server (CreateUserRequest). */
export const PASSWORD_MIN_LENGTH = 12;

// Without the characters mistaken for one another when copied by hand (0 O, 1 l I).
const CHARACTERS = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/** A provisional password: four groups of four characters, drawn by the browser. */
export function generatePassword(): string {
  const letters: string[] = [];
  while (letters.length < 16) {
    const [draw] = crypto.getRandomValues(new Uint8Array(1));
    // Above the last whole multiple, some characters would come out more often.
    if (draw < 256 - (256 % CHARACTERS.length)) {
      letters.push(CHARACTERS[draw % CHARACTERS.length]);
    }
  }
  return letters.join("").replace(/(.{4})(?=.)/g, "$1-");
}
