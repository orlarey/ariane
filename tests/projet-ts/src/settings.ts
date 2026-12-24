import { counter } from "./store";

export enum Mode { Loud, Quiet = "quiet" }

export type Options = {
  mode: Mode;
  size?: { width: number; height: number };
};

const settings: Options = { mode: Mode.Loud, size: { width: 1, height: 2 } };
settings.size!.width = counter.value;

export default settings;
