/** What has an area. */
export interface Shape {
  name: string;
  area(): number;
  onChange?: (s: Shape) => void;
}

export abstract class Base implements Shape {
  name = "base";
  abstract area(): number;
  describe(): string { return this.name + " " + this.area(); }
}

export class Square extends Base {
  constructor(private side: number) {
    super();
    this.name = "square";
  }
  area() { return this.side ** 2; }
  describe() { return "a " + super.describe(); }
}

export class Circle extends Base {
  radius = unit();
  onGrow = () => { this.radius++; };
  area() { return Math.PI * this.radius ** 2; }
}

function unit() { return 1; }
