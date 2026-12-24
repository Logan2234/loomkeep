import { bannerMessage } from "#lib/api/validation-messages.js";
import { toast } from "#lib/ui/toast-store.svelte.js";

const MAX_STEPS = 50;

/**
 * What customising the home on the page itself needs: every change saved as it
 * is made, and undone one at a time. One request at a time, the latest state
 * replacing the ones waiting, so a slow answer never overwrites a newer page.
 */
export class LayoutAutosave<State> {
  #steps = $state.raw<State[]>([]);
  readonly #save: (state: State) => Promise<unknown>;
  #waiting: { state: State } | null = null;
  #running: Promise<void> | null = null;

  constructor(save: (state: State) => Promise<unknown>) {
    this.#save = save;
  }

  get canUndo(): boolean {
    return this.#steps.length > 0;
  }

  change(before: State, after: State): void {
    this.#steps = [...this.#steps, before].slice(-MAX_STEPS);
    this.#push(after);
  }

  /** The state to go back to, already on its way to the server. */
  undo(): State | undefined {
    const previous = this.#steps.at(-1);
    if (previous === undefined) return undefined;
    this.#steps = this.#steps.slice(0, -1);
    this.#push(previous);
    return previous;
  }

  /** Once nothing is left to save. */
  settled(): Promise<void> {
    return this.#running ?? Promise.resolve();
  }

  #push(state: State): void {
    this.#waiting = { state };
    this.#running ??= this.#drain();
  }

  async #drain(): Promise<void> {
    while (this.#waiting) {
      const { state } = this.#waiting;
      this.#waiting = null;

      try {
        await this.#save(state);
      } catch (error) {
        const message = bannerMessage(error, []);
        if (message) toast.error(message);
      }
    }

    this.#running = null;
  }
}
