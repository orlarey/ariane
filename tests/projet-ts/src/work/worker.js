import { heavy } from "../heavy";

class Task {
  constructor(n) { this.n = n; this.done = () => heavy(this.n); }
  run() { return this.done() + this.n; }
}
onmessage = (e) => { postMessage(new Task(e.data).run()); };
