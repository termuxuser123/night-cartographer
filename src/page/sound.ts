/** The parts of assets/sfx.js the page plays. */
export interface Sfx {
  unlock(): unknown;
  setMuted(muted: boolean): void;
  zoom(direction: "in" | "out"): void;
  blinds(seconds?: number): void;
  birds(count?: number, spread?: number): void;
  lampClick(): void;
  shiftChime(): void;
  ringStart(): void;
  ringStop(): void;
  beep(): void;
}

export interface Sound {
  readonly on: boolean;
  toggle(): void;
  play(effect: (sfx: Sfx) => void): void;
}

/** Off until someone turns it on: browsers play nothing before a click anyway. */
export function makeSound(sfx: Sfx | undefined): Sound {
  let on = false;
  return {
    get on() {
      return on;
    },
    toggle() {
      on = !on;
      if (on) sfx?.unlock();
      else sfx?.ringStop();
      sfx?.setMuted(!on);
    },
    play(effect) {
      if (on && sfx !== undefined) effect(sfx);
    },
  };
}
