import { countdown } from "./aiCountdown";
import { whileWorking } from "./clickedButton";

/** Every launch of the AI by a user: a few seconds to cancel it, then the request. */
export function launchAi<T>(action: () => Promise<T>): Promise<T> {
  return whileWorking(async () => {
    await countdown();
    return action();
  });
}
