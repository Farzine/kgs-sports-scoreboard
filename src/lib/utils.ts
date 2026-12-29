import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

const merge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: ["heading", "title", "display"] }],
    },
  },
});

export const cn = (...inputs: ClassValue[]) => merge(clsx(inputs));

export const plural = (count: number, one: string, many = `${one}s`) =>
  `${count} ${count === 1 ? one : many}`;

/** A label inside a sentence. "Group B" keeps its letter. */
export const inText = (label: string) =>
  label.charAt(0).toLowerCase() + label.slice(1);
