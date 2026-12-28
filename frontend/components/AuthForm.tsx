"use client";

import { useMutation } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { errorMessage, fieldErrors, register, signIn } from "@/lib/api";
import { css, skyAt } from "@/lib/sky";
import { currentPlace } from "@/lib/startPlace";
import { useNow } from "@/lib/useNow";
import { usePreferences } from "@/lib/usePreferences";
import { Field } from "./Field";
import { Sky } from "./Sky";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const { preferences } = usePreferences();
  const place = currentPlace.useValue();
  const now = useNow();
  const [form, setForm] = useState({ username: "", email: "", password: "" });
  const joining = mode === "register";

  const submit = useMutation({
    mutationFn: () =>
      joining
        ? register(form, preferences)
        : signIn(form.username.trim(), form.password),
    onSuccess: () => router.push("/"),
  });
  // Usually instant, so a longer wait means the server was asleep
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!submit.isPending) return;
    const timer = setTimeout(() => setSlow(true), 3000);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [submit.isPending]);
  const errors = submit.error ? fieldErrors(submit.error) : {};
  const set = (key: keyof typeof form) => (value: string) =>
    setForm({ ...form, [key]: value });

  const sky = skyAt({
    epoch: now,
    latitude: place?.latitude ?? 45,
    longitude: place?.longitude ?? 0,
    cloud: 35,
    code: 1,
    windSpeed: 3,
    windDirection: 270,
    temperature: 10,
  });

  return (
    <div
      className="relative isolate flex min-h-svh flex-col bg-ground"
      style={{ "--ground": css(sky.ground) } as React.CSSProperties}
    >
      <div className="absolute inset-0 -z-10">
        <Sky state={sky} />
      </div>
      <header className="px-5 pt-5 sm:px-8">
        <Link href="/" className="text-lg font-bold tracking-tight">
          TarnLight
        </Link>
      </header>
      <main className="m-auto w-full max-w-md px-5 py-10">
        <div className="rounded-2xl border border-line bg-[rgb(10_20_30/0.86)] p-7">
          <h1 className="mb-6 text-3xl font-semibold tracking-tight">
            {joining ? "Create your account" : "Sign in"}
          </h1>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              submit.mutate();
            }}
            className="space-y-4"
          >
            <Field
              label={joining ? "Username" : "Username or email"}
              value={form.username}
              onChange={set("username")}
              error={errors.username}
              autoComplete="username"
              autoCapitalize="none"
              {...(joining && { minLength: 3, maxLength: 50 })}
            />
            {joining && (
              <Field
                label="Email"
                type="email"
                value={form.email}
                onChange={set("email")}
                error={errors.email}
                autoComplete="email"
              />
            )}
            <Field
              label="Password"
              type="password"
              value={form.password}
              onChange={set("password")}
              error={errors.password}
              hint={joining ? "At least 8 characters" : undefined}
              autoComplete={joining ? "new-password" : "current-password"}
              {...(joining && { minLength: 8, maxLength: 72 })}
            />
            {submit.error && Object.keys(errors).length === 0 && (
              <p role="alert" className="text-alarm">
                {errorMessage(submit.error)}
              </p>
            )}
            <button
              type="submit"
              disabled={submit.isPending}
              className="btn btn-primary w-full"
            >
              {submit.isPending
                ? "One moment"
                : joining
                  ? "Create account"
                  : "Sign in"}
            </button>
            <output className="block empty:hidden">
              {slow && "Waking the server up. This can take about a minute."}
            </output>
          </form>
          <p className="mt-6">
            {joining ? "Already have an account? " : "New here? "}
            <Link
              href={joining ? "/auth/login" : "/auth/register"}
              className="font-semibold underline underline-offset-4"
            >
              {joining ? "Sign in" : "Create an account"}
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
