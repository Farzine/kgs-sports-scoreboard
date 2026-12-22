import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { KiteMark } from "@/components/brand/emblem";
import { getUser } from "@/server/session";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = {
  title: "Sign in",
  robots: { index: false },
};

export default async function LoginPage({
  searchParams,
}: PageProps<"/admin/login">) {
  if (await getUser()) redirect("/admin");
  const { next } = await searchParams;
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <KiteMark className="h-14 text-primary" />
        <h1 className="mt-6 text-3xl">Organiser sign-in</h1>
        <p className="mt-2 text-muted-foreground">
          Accounts are created by a super admin. Scores are public and need no
          account.
        </p>
        <SignInForm next={typeof next === "string" ? next : ""} />
        <p className="mt-8 text-sm">
          <Link
            href="/"
            className="text-muted-foreground underline underline-offset-4 hover:text-foreground"
          >
            Back to the scores
          </Link>
        </p>
      </div>
    </main>
  );
}
