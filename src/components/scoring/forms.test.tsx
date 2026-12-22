// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { OrderList } from "@/components/admin/order-list";
import { fifa, type FifaScore } from "@/sports/fifa";
import { tableTennis, type TableTennisScore } from "@/sports/table-tennis";
import { FifaForm } from "./fifa-form";
import { TableTennisForm } from "./table-tennis-form";

afterEach(cleanup);

const names = { a: "Arif", b: "Sadia" };

/** Holds the value like the score desk does and keeps the latest one. */
function show<T>(
  start: T,
  form: (value: T, onChange: (value: T) => void) => ReactNode,
) {
  const latest = { value: start };
  function Host() {
    const [value, setValue] = useState(start);
    return form(value, (next) => {
      latest.value = next;
      setValue(next);
    });
  }
  render(<Host />);
  return latest;
}

describe("FIFA form", () => {
  const start: FifaScore = {
    goals: { a: 1, b: 1 },
    extra: null,
    pens: { a: 4, b: 3 },
  };
  const form = (mustDecide: boolean) =>
    show(start, (value, onChange) => (
      <FifaForm
        value={value}
        onChange={onChange}
        rules={fifa.defaultRules}
        names={names}
        mustDecide={mustDecide}
      />
    ));

  it("drops the shootout once the score is not level any more", async () => {
    const latest = form(true);
    await userEvent.click(
      screen.getByRole("button", { name: "Goals, Arif: one more" }),
    );
    expect(latest.value).toEqual({
      goals: { a: 2, b: 1 },
      extra: null,
      pens: null,
    });
    expect(screen.queryByText(/penalties/i)).toBeNull();
  });

  it("does not go below zero", async () => {
    const latest = form(true);
    const less = screen.getByRole("button", { name: "Goals, Arif: one less" });
    await userEvent.click(less);
    await userEvent.click(less);
    expect(latest.value.goals).toEqual({ a: 0, b: 1 });
  });
});

describe("Table tennis form", () => {
  it("starts the next game by itself and stops after the last point", async () => {
    const latest = show<TableTennisScore>(
      {
        games: [
          { a: 11, b: 3 },
          { a: 9, b: 9 },
        ],
      },
      (value, onChange) => (
        <TableTennisForm
          value={value}
          onChange={onChange}
          rules={tableTennis.defaultRules}
          names={names}
          mustDecide
        />
      ),
    );
    const point = screen.getByRole("button", { name: "Point for Sadia" });
    await userEvent.click(point);
    await userEvent.click(point);
    expect(latest.value.games.at(-1)).toEqual({ a: 9, b: 11 });
    await userEvent.click(point);
    expect(latest.value.games).toHaveLength(3);
    expect(latest.value.games.at(-1)).toEqual({ a: 0, b: 1 });
  });
});

describe("Order list", () => {
  it("can be sorted with the keyboard", async () => {
    const latest = show(["x", "y", "z"], (value, onChange) => (
      <OrderList
        fixed
        value={value}
        onChange={onChange}
        options={value.map((id) => ({ value: id, label: id.toUpperCase() }))}
      />
    ));
    screen.getByRole("button", { name: "Move Z up" }).focus();
    await userEvent.keyboard("{Enter}{Enter}");
    expect(latest.value).toEqual(["z", "x", "y"]);
    expect(screen.getByRole("button", { name: "Move Z up" })).toHaveProperty(
      "disabled",
      true,
    );
  });
});
