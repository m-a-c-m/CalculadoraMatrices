export const MAX_MATRIX_SIZE = 6;

type Fraction = { numerator: bigint; denominator: bigint };
type Matrix = Fraction[][];
export type MatrixOperation = "add" | "subtract" | "multiply" | "transpose" | "determinant" | "inverse" | "rank" | "solve";

const zero = BigInt(0);
const one = BigInt(1);

function fraction(numerator: bigint, denominator = one): Fraction {
  let a = numerator < zero ? -numerator : numerator;
  let b = denominator < zero ? -denominator : denominator;
  while (b !== zero) {
    [a, b] = [b, a % b];
  }
  const divisor = denominator < zero ? -a : a;
  return { numerator: numerator / divisor, denominator: denominator / divisor };
}

function add(a: Fraction, b: Fraction): Fraction {
  return fraction(a.numerator * b.denominator + b.numerator * a.denominator, a.denominator * b.denominator);
}

function multiply(a: Fraction, b: Fraction): Fraction {
  return fraction(a.numerator * b.numerator, a.denominator * b.denominator);
}

function divide(a: Fraction, b: Fraction): Fraction {
  return fraction(a.numerator * b.denominator, a.denominator * b.numerator);
}

const negate = (value: Fraction): Fraction => ({ ...value, numerator: -value.numerator });
const format = ({ numerator, denominator }: Fraction) =>
  denominator === one ? String(numerator) : `${numerator}/${denominator}`;
const displayMatrix = (matrix: Matrix) => matrix.map((row) => row.map(format));

export type MatrixError = {
  code: "empty" | "size" | "ragged" | "number" | "zeroDenominator";
  input: "A" | "B" | "b";
  row?: number;
  column?: number;
} | { code: "addShape" | "multiplyShape" | "square" | "vectorShape" };

export function parseMatrix(text: string, input: "A" | "B" | "b" = "A"): Matrix | MatrixError {
  const trimmed = text.replace(/−/g, "-").trim();
  if (!trimmed) return { code: "empty", input };
  const rows = trimmed.split(/\r?\n/).filter((line) => line.trim()).map((row) => row.trim().split(/\s+/));
  if (rows.length > MAX_MATRIX_SIZE || rows.some((row) => row.length > MAX_MATRIX_SIZE)) {
    return { code: "size", input };
  }
  const matrix: Matrix = [];
  for (const [rowIndex, row] of rows.entries()) {
    if (!row[0] || row.length !== rows[0].length) return { code: "ragged", input, row: rowIndex + 1 };
    const values: Fraction[] = [];
    for (const [columnIndex, token] of row.entries()) {
      const location = { input, row: rowIndex + 1, column: columnIndex + 1 };
      if (token.length > 32) return { code: "number", ...location };
      const ratio = /^([+-]?\d+)\/([+-]?\d+)$/.exec(token);
      if (ratio) {
        const denominator = BigInt(ratio[2]);
        if (denominator === zero) return { code: "zeroDenominator", ...location };
        values.push(fraction(BigInt(ratio[1]), denominator));
        continue;
      }
      const decimal = /^([+-]?)(\d*)(?:[.,](\d+))?$/.exec(token);
      if (!decimal || !(decimal[2] || decimal[3])) return { code: "number", ...location };
      const digits = decimal[3] ?? "";
      values.push(fraction(BigInt(decimal[1] + decimal[2] + digits), BigInt(10) ** BigInt(digits.length)));
    }
    matrix.push(values);
  }
  return matrix;
}

type RowAction =
  | { kind: "swap"; row: number; other: number }
  | { kind: "divide"; row: number; factor: string }
  | { kind: "subtract"; row: number; other: number; factor: string };
export type MatrixStep = RowAction & { matrix: string[][] };

function eliminate(matrix: Matrix, columns: number, reduced: boolean) {
  const rows = matrix.map((row) => [...row]);
  const steps: MatrixStep[] = [];
  const pivots: number[] = [];
  let determinant = fraction(one);
  const record = (action: RowAction) => steps.push({ ...action, matrix: displayMatrix(rows) });

  for (let column = 0; column < columns && pivots.length < rows.length; column++) {
    const row = pivots.length;
    const pivotRow = rows.findIndex((values, index) => index >= row && values[column].numerator !== zero);
    if (pivotRow === -1) continue;
    if (pivotRow !== row) {
      [rows[row], rows[pivotRow]] = [rows[pivotRow], rows[row]];
      determinant = negate(determinant);
      record({ kind: "swap", row, other: pivotRow });
    }
    const pivot = rows[row][column];
    determinant = multiply(determinant, pivot);
    if (reduced && pivot.numerator !== pivot.denominator) {
      rows[row] = rows[row].map((value) => divide(value, pivot));
      record({ kind: "divide", row, factor: format(pivot) });
    }
    for (let target = row + 1; target < rows.length; target++) {
      if (rows[target][column].numerator === zero) continue;
      const factor = divide(rows[target][column], rows[row][column]);
      rows[target] = rows[target].map((value, index) => add(value, negate(multiply(factor, rows[row][index]))));
      record({ kind: "subtract", row: target, other: row, factor: format(factor) });
    }
    pivots.push(column);
  }

  if (reduced) {
    for (let row = pivots.length - 1; row >= 0; row--) {
      for (let target = row - 1; target >= 0; target--) {
        const factor = rows[target][pivots[row]];
        if (factor.numerator === zero) continue;
        rows[target] = rows[target].map((value, index) => add(value, negate(multiply(factor, rows[row][index]))));
        record({ kind: "subtract", row: target, other: row, factor: format(factor) });
      }
    }
  }
  return { rows, steps, pivots, determinant };
}

export type MatrixResult = {
  matrix?: string[][];
  firstProductTerms?: [string, string][];
  scalar?: string;
  status?: "singular" | "none" | "unique" | "infinite";
  solution?: string[];
  trace?: { initial: string[][]; steps: MatrixStep[]; separator?: number };
};

export function matrixResultText(result: MatrixResult): string {
  if (result.matrix) return result.matrix.map((row) => row.join("\t")).join("\n");
  if (result.solution) return result.solution.map((value, i) => `x${i + 1} = ${value}`).join("\n");
  return result.scalar ?? "";
}

export function calculateMatrix(operation: MatrixOperation, inputA: string, inputB = ""): MatrixResult | MatrixError {
  const a = parseMatrix(inputA);
  if (!Array.isArray(a)) return a;
  const height = a.length;
  const width = a[0].length;
  if ((operation === "inverse" || operation === "determinant") && width !== height) return { code: "square" };
  if (operation === "transpose") return { matrix: displayMatrix(a[0].map((_, column) => a.map((row) => row[column]))) };

  let augmented = a;
  if (operation === "add" || operation === "subtract" || operation === "multiply" || operation === "solve") {
    const b = parseMatrix(inputB, operation === "solve" ? "b" : "B");
    if (!Array.isArray(b)) return b;
    if (operation === "add" || operation === "subtract") {
      if (height !== b.length || width !== b[0].length) return { code: "addShape" };
      return { matrix: displayMatrix(a.map((row, i) => row.map((value, j) =>
        add(value, operation === "subtract" ? negate(b[i][j]) : b[i][j]),
      ))) };
    }
    if (operation === "multiply") {
      if (width !== b.length) return { code: "multiplyShape" };
      return {
        matrix: displayMatrix(a.map((row) => b[0].map((_, j) =>
          row.reduce((sum, value, k) => add(sum, multiply(value, b[k][j])), fraction(zero)),
        ))),
        firstProductTerms: a[0].map((value, k) => [format(value), format(b[k][0])]),
      };
    }
    if (b.length !== height || b[0].length !== 1) return { code: "vectorShape" };
    augmented = a.map((row, i) => [...row, b[i][0]]);
  }
  if (operation === "inverse") {
    augmented = a.map((row, i) => [...row, ...row.map((_, j) => fraction(i === j ? one : zero))]);
  }

  const { rows, steps, pivots, determinant } = eliminate(augmented, width, operation === "inverse" || operation === "solve");
  const trace = { initial: displayMatrix(augmented), steps, separator: augmented === a ? undefined : width };
  if (operation === "rank") return { scalar: String(pivots.length), trace };
  if (operation === "determinant") return { scalar: pivots.length === width ? format(determinant) : "0", trace };
  if (operation === "inverse") {
    return pivots.length === width
      ? { matrix: displayMatrix(rows.map((row) => row.slice(width))), trace }
      : { status: "singular", trace };
  }
  if (rows.slice(pivots.length).some((row) => row[width].numerator !== zero)) return { status: "none", trace };
  const solution = a[0].map((_, column) => {
    const pivotRow = pivots.indexOf(column);
    if (pivotRow === -1) return `t${column + 1}`;
    const row = rows[pivotRow];
    let expression = row[width].numerator === zero ? "" : format(row[width]);
    for (let j = 0; j < width; j++) {
      if (pivots.includes(j) || row[j].numerator === zero) continue;
      const coefficient = negate(row[j]);
      const negative = coefficient.numerator < zero;
      const absolute = negative ? negate(coefficient) : coefficient;
      const term = `${absolute.numerator === absolute.denominator ? "" : `${format(absolute)} · `}t${j + 1}`;
      expression += negative ? `${expression ? " − " : "−"}${term}` : `${expression ? " + " : ""}${term}`;
    }
    return expression || "0";
  });
  return { status: pivots.length === width ? "unique" : "infinite", solution, trace };
}
