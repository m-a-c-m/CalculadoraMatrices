"use client";

import { useState } from "react";
import { calculateMatrix, matrixResultText, type MatrixError, type MatrixOperation, type MatrixStep } from "@/lib/matrices";

const operations = {
  add: ["Suma", "Addition"],
  subtract: ["Resta", "Subtraction"],
  multiply: ["Producto", "Multiplication"],
  transpose: ["Transpuesta", "Transpose"],
  determinant: ["Determinante", "Determinant"],
  inverse: ["Inversa", "Inverse"],
  rank: ["Rango", "Rank"],
  solve: ["Sistema por Gauss", "Gaussian elimination"],
} satisfies Record<MatrixOperation, [string, string]>;

const control = "rounded-lg border border-text-muted bg-surface px-3 py-2 text-text focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";

function errorText(error: MatrixError, es: boolean) {
  switch (error.code) {
    case "empty":
      return es ? `Escribe los valores de ${error.input} antes de calcular.` : `Enter the values of ${error.input} before calculating.`;
    case "size":
      return es ? `${error.input} debe tener entre 1 y 6 filas y columnas.` : `${error.input} must have between 1 and 6 rows and columns.`;
    case "ragged":
      return es ? `${error.input}, fila ${error.row}: todas las filas deben tener la misma longitud.` : `${error.input}, row ${error.row}: all rows must have the same length.`;
    case "number":
    case "zeroDenominator": {
      const location = es ? `${error.input}, fila ${error.row}, columna ${error.column}.` : `${error.input}, row ${error.row}, column ${error.column}.`;
      if (error.code === "zeroDenominator") return location + (es ? " El denominador debe ser distinto de cero." : " The denominator must be nonzero.");
      return location + (es ? " Usa un entero, decimal o fracción de hasta 32 caracteres." : " Enter an integer, decimal or fraction of up to 32 characters.");
    }
    case "addShape":
      return es ? "Para sumar o restar, A y B deben tener las mismas dimensiones." : "To add or subtract, A and B must have the same dimensions.";
    case "multiplyShape":
      return es ? "El número de columnas de A debe coincidir con el número de filas de B." : "The number of columns in A must match the number of rows in B.";
    case "square":
      return es ? "Esta operación requiere una matriz A cuadrada." : "This operation requires a square matrix A.";
    case "vectorShape":
      return es ? "Escribe b en una sola columna, con un valor por cada fila de A." : "Enter b as one column with one value per row of A.";
  }
}

function rowAction(step: MatrixStep, prefix: string) {
  const row = `${prefix}${step.row + 1}`;
  switch (step.kind) {
    case "swap": return `${row} ↔ ${prefix}${step.other + 1}`;
    case "divide": return `${row} ← ${row} ÷ (${step.factor})`;
    case "subtract": return step.factor.startsWith("-")
      ? `${row} ← ${row} + (${step.factor.slice(1)}) × ${prefix}${step.other + 1}`
      : `${row} ← ${row} − (${step.factor}) × ${prefix}${step.other + 1}`;
  }
}

function MatrixTable({ matrix, label, separator }: { matrix: string[][]; label: string; separator?: number }) {
  return (
    <div className="max-w-full overflow-x-auto focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary"
      tabIndex={0} role="region" aria-label={label}>
      <table className="border-collapse font-mono text-sm">
        <caption className="sr-only">{label}</caption>
        <tbody>
          {matrix.map((row, i) => <tr key={i}>
            {row.map((value, j) => <td key={j} className={`whitespace-nowrap px-3 py-1 text-right ${j === separator ? "border-l-2 border-border" : ""}`}>{value}</td>)}
          </tr>)}
        </tbody>
      </table>
    </div>
  );
}

export default function MatrixCalculator({ locale }: { locale?: string }) {
  const es = locale !== "en";
  const [operation, setOperation] = useState<MatrixOperation>("add");
  const [a, setA] = useState("2 1\n1 -1");
  const [b, setB] = useState("1/2 0\n0 1/2");
  const [rhs, setRhs] = useState("1\n0");
  const [result, setResult] = useState<ReturnType<typeof calculateMatrix> | null>(null);
  const [copyFeedback, setCopyFeedback] = useState<{ result: typeof result; message: string } | null>(null);
  const error = result && "code" in result ? result : null;
  const outcome = result && !("code" in result) ? result : null;
  const secondMatrix = operation === "add" || operation === "subtract" || operation === "multiply";
  const solving = operation === "solve";
  const secondLabel = solving ? (es ? "Términos independientes b" : "Right-hand side b") : (es ? "Matriz B" : "Matrix B");
  const resultLabel = es ? "Resultado" : "Result";
  const statuses = {
    singular: es ? "La matriz es singular y no tiene inversa." : "The matrix is singular and has no inverse.",
    none: es ? "El sistema no tiene solución. En la matriz final hay una fila que iguala cero a un número distinto de cero." : "The system has no solution. In the final matrix, one row sets zero equal to a nonzero number.",
    unique: es ? "El sistema tiene una solución única." : "The system has a unique solution.",
    infinite: es ? "El sistema tiene infinitas soluciones. Cada parámetro t es libre." : "The system has infinitely many solutions. Each parameter t is free.",
  };
  const exportText = outcome ? matrixResultText(outcome) : "";

  async function copyResult() {
    let message: string;
    try {
      await navigator.clipboard.writeText(exportText);
      message = es ? "Resultado copiado." : "Result copied.";
    } catch {
      message = es ? "No se pudo copiar. Puedes seleccionar el resultado y copiarlo manualmente." : "Could not copy. You can select the result and copy it manually.";
    }
    setCopyFeedback({ result, message });
  }

  return (
    <div className="min-w-0 space-y-5">
      <form className="space-y-4" onSubmit={(event) => {
        event.preventDefault();
        setResult(calculateMatrix(operation, a, solving ? rhs : b));
      }}>
        <label className="flex flex-col gap-1 text-sm font-medium sm:max-w-xs">
          {es ? "Operación" : "Operation"}
          <select className={`${control} min-h-11 text-base`} value={operation} onChange={(event) => {
            setOperation(event.target.value as MatrixOperation);
            setResult(null);
          }}>
            {(Object.keys(operations) as MatrixOperation[]).map((id) =>
              <option key={id} value={id}>{operations[id][es ? 0 : 1]}</option>,
            )}
          </select>
        </label>
        <p id="matrix-format" className="text-sm text-text-muted">
          {es
            ? "Escribe una fila por línea y separa los valores con espacios. También puedes pegar un rango sin celdas vacías. Admite enteros, fracciones como 1/3 y decimales con punto o coma. Hasta 6 filas y 6 columnas."
            : "Enter one row per line with spaces between values. You can also paste a range with no empty cells. Use integers, fractions such as 1/3, or decimals with a point or comma. Up to 6 rows and 6 columns."}
        </p>
        <div className={`grid grid-cols-1 gap-3 ${secondMatrix || solving ? "sm:grid-cols-2" : ""}`}>
          <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
            {es ? "Matriz A" : "Matrix A"}
            <textarea className={`${control} w-full font-mono text-base`} rows={6} value={a}
              aria-describedby={error && "input" in error && error.input === "A" ? "matrix-format matrix-error" : "matrix-format"}
              aria-invalid={Boolean(error && "input" in error && error.input === "A")}
              spellCheck={false} autoCapitalize="off" autoComplete="off"
              onChange={(event) => { setA(event.target.value); setResult(null); }} />
          </label>
          {(secondMatrix || solving) && <label className="flex min-w-0 flex-col gap-1 text-sm font-medium">
            {secondLabel}
            <textarea className={`${control} w-full font-mono text-base`} rows={6} value={solving ? rhs : b}
              aria-describedby={error && "input" in error && error.input !== "A" ? "matrix-format matrix-error" : "matrix-format"}
              aria-invalid={Boolean(error && "input" in error && error.input !== "A")}
              spellCheck={false} autoCapitalize="off" autoComplete="off"
              onChange={(event) => {
                if (solving) setRhs(event.target.value);
                else setB(event.target.value);
                setResult(null);
              }} />
          </label>}
        </div>
        <button type="submit" className="min-h-11 w-full rounded-lg bg-primary px-4 py-2 font-semibold text-background focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:w-auto">
          {es ? "Calcular" : "Calculate"}
        </button>
      </form>

      <div role="status" className={error ? undefined : "sr-only"}>
        {error && <p id="matrix-error" className="rounded-lg border border-border/40 bg-surface px-3 py-2 text-text">{errorText(error, es)}</p>}
        {outcome && (outcome.status ? statuses[outcome.status] : es ? "Cálculo completado." : "Calculation complete.")}
      </div>
      {!result && <p className="text-sm text-text-muted">
        {es ? "Pulsa Calcular para ver el resultado de los valores actuales." : "Select Calculate to see the result for the current inputs."}
      </p>}
      {outcome && <section aria-label={resultLabel} className="min-w-0 space-y-2 rounded-lg border border-border/40 bg-surface p-3">
        <h2 className="font-semibold">{resultLabel}</h2>
        {outcome.status && <p>{statuses[outcome.status]}</p>}
        {outcome.scalar !== undefined && <p className="break-all">
          <span className="font-medium">{operations[operation][es ? 0 : 1]}: </span>
          <span className="font-mono">{outcome.scalar}</span>
        </p>}
        {outcome.matrix && <MatrixTable matrix={outcome.matrix} label={es ? "Matriz resultante" : "Result matrix"} />}
        {outcome.matrix && outcome.firstProductTerms && <p className="break-words text-sm text-text-muted">
          {es ? "Para obtener la primera celda, multiplica los valores de la primera fila de A por los de la primera columna de B en el mismo orden y suma los productos."
            : "To get the first cell, multiply each value in the first row of A by the corresponding value in the first column of B, then add the products."}
          <code className="mt-1 block">
            {outcome.firstProductTerms.map(([a, b]) => `(${a}) × (${b})`).join(" + ")} = {outcome.matrix[0][0]}
          </code>
        </p>}
        {outcome.solution && <ul className="space-y-1 break-words font-mono">
          {outcome.solution.map((value, i) => <li key={i}>x{i + 1} = {value}</li>)}
        </ul>}
        {exportText && <>
          <button type="button" className={`${control} min-h-11 w-full sm:w-auto`} onClick={copyResult}>
            {es ? "Copiar resultado exacto" : "Copy exact result"}
          </button>
          <p role="status" className="text-sm text-text-muted">
            {copyFeedback?.result === result && copyFeedback.message}
          </p>
          {outcome.matrix && <p className="text-sm text-text-muted">
            {es ? "Si pegas el resultado en una hoja de cálculo, usa celdas con formato de texto para conservar las fracciones."
              : "If you paste the result into a spreadsheet, format the cells as text to preserve fractions."}
          </p>}
        </>}
      </section>}

      {outcome?.trace && <details className="min-w-0 rounded-lg border border-border/40 bg-surface p-3" open>
        <summary className="min-h-11 cursor-pointer rounded py-2 font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">
          {es ? "Operaciones por filas" : "Row operations"}
        </summary>
        <p className="mt-2 text-sm text-text-muted">
          {es ? "F indica una fila. La flecha indica cómo se sustituye." : "R denotes a row. The arrow shows how it is replaced."}
        </p>
        {operation === "determinant" && <p className="mt-2 text-sm text-text-muted">
          {es ? "Multiplica los valores de la diagonal de la matriz final y cambia el signo por cada intercambio de filas. Si falta algún pivote, el determinante es cero."
            : "Multiply the diagonal entries of the final matrix and flip the sign for each row swap. If there are fewer pivots than rows, the determinant is zero."}
        </p>}
        {operation === "rank" && <p className="mt-2 text-sm text-text-muted">
          {es ? "El rango es el número de filas no nulas en la matriz escalonada."
            : "The rank is the number of nonzero rows in the echelon matrix."}
        </p>}
        <p className="mt-3 text-sm font-medium">{es ? "Matriz inicial" : "Initial matrix"}</p>
        <MatrixTable matrix={outcome.trace.initial} separator={outcome.trace.separator} label={es ? "Matriz inicial" : "Initial matrix"} />
        {outcome.trace.steps.length === 0 && <p className="mt-2 text-sm">{es ? "No hizo falta modificar ninguna fila." : "No row operations were needed."}</p>}
        <ol className="mt-3 list-decimal space-y-3 pl-6">
          {outcome.trace.steps.map((step, index) => <li key={index}>
            <p className="break-words font-mono text-sm">{rowAction(step, es ? "F" : "R")}</p>
            <MatrixTable matrix={step.matrix} separator={outcome.trace?.separator}
              label={es ? `Matriz tras el paso ${index + 1}` : `Matrix after step ${index + 1}`} />
          </li>)}
        </ol>
      </details>}
    </div>
  );
}
