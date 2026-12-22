"use client";

import { useState } from "react";
import { confirmResultsAction, decideTieAction } from "@/app/admin/actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { Tie } from "@/tournament/reconcile";
import { OrderList } from "./order-list";
import { useRun } from "./run";

export function TieDesk({
  competitionId,
  tie,
  names,
  settled = false,
}: {
  competitionId: string;
  tie: Tie;
  settled?: boolean;
  names: Record<string, string>;
}) {
  const { run, pending } = useRun();
  const [order, setOrder] = useState(tie.entryIds);
  return (
    <div
      className={cn(
        "rounded-lg border p-4",
        settled ? "border-border" : "border-gold/60",
      )}
    >
      <h3 className="text-lg">Tie in {tie.label.toLowerCase()}</h3>
      <p className="mt-1 mb-3 text-sm text-muted-foreground">
        {settled
          ? "You settled this one. Change the order if it was a mistake."
          : "Every tie-break is level. Play a decider or draw lots, then put them in order, best first."}
      </p>
      <OrderList
        fixed
        value={order}
        onChange={setOrder}
        options={tie.entryIds.map((id) => ({ value: id, label: names[id]! }))}
      />
      <Button
        className="mt-3"
        variant={settled ? "secondary" : "primary"}
        disabled={settled && order.join() === tie.entryIds.join()}
        pending={pending}
        onClick={() =>
          run(
            (confirmed) =>
              decideTieAction({
                competitionId,
                key: tie.key,
                entryIds: order,
                confirmed,
              }),
            {
              ask: {
                title: "Use this order?",
                details: order.map((id, index) => `${index + 1}. ${names[id]}`),
                action: "Settle the tie",
              },
              success: "The tie is settled",
            },
          )
        }
      >
        {settled ? "Change the order" : "Settle the tie"}
      </Button>
    </div>
  );
}

export function ConfirmButton({ id, name }: { id: string; name: string }) {
  const { run, pending } = useRun();
  return (
    <Button
      size="lg"
      pending={pending}
      onClick={() =>
        run(() => confirmResultsAction({ competitionId: id }), {
          ask: {
            title: `Confirm the results of ${name}?`,
            body: "The winners are announced and the championship points are given. A later correction takes the confirmation back.",
            action: "Confirm results",
          },
          success: `${name} is final`,
        })
      }
    >
      Confirm results
    </Button>
  );
}
