import type { Diagram } from "./types.ts";

export function pushUndoSnapshot(history: Diagram[], diagram: Diagram): Diagram[] {
  const snapshot = JSON.parse(JSON.stringify(diagram)) as Diagram;
  return [...history.slice(-49), snapshot];
}

export function popUndoSnapshot(history: Diagram[]): { snapshot: Diagram; remaining: Diagram[] } | null {
  const snapshot = history[history.length - 1];
  if (!snapshot) return null;
  return { snapshot, remaining: history.slice(0, -1) };
}
