"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { signInAction } from "../actions";

export function SignInForm({ next }: { next: string }) {
  const [result, submit, pending] = useActionState(signInAction, null);
  // React empties a form after its action. The email should survive that.
  const [email, setEmail] = useState("");
  return (
    <form action={submit} className="mt-8 space-y-5">
      <input type="hidden" name="next" value={next} />
      <Field label="Email">
        {(props) => (
          <Input
            {...props}
            name="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            type="email"
            autoComplete="username"
            required
          />
        )}
      </Field>
      <Field label="Password">
        {(props) => (
          <Input
            {...props}
            name="password"
            type="password"
            autoComplete="current-password"
            required
          />
        )}
      </Field>
      {result && !result.ok && (
        <p role="alert" className="text-destructive">
          {result.message}
        </p>
      )}
      <Button type="submit" size="lg" className="w-full" pending={pending}>
        Sign in
      </Button>
    </form>
  );
}
