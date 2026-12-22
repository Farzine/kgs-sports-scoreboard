import { ViewTransition, type ReactNode } from "react";

/**
 * Lets a page come in when its address was opened. A new score draws the same
 * page again, and that must not move anything.
 */
export const PageMotion = ({ children }: { children: ReactNode }) => (
  <ViewTransition enter="page-in" exit="page-out" default="none">
    <div>{children}</div>
  </ViewTransition>
);
