"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";
import { Avatar } from "@/components/AccountMenu";
import { Dialog } from "@/components/Dialog";
import { Field } from "@/components/Field";
import { Icon } from "@/components/Icon";
import { toast } from "@/components/Toast";
import { Choice } from "@/components/UnitToggle";
import {
  changePassword,
  deleteAccount,
  errorMessage,
  fieldErrors,
  getProfile,
  rename,
  saveAvatar,
  signOutEverywhere,
} from "@/lib/api";
import { session, type User } from "@/lib/session";
import { usePreferences } from "@/lib/usePreferences";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-x-10 gap-y-4 border-t border-line py-8 md:grid-cols-[13rem_1fr]">
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="max-w-md space-y-4">{children}</div>
    </section>
  );
}

function Problem({ error }: { error: unknown }) {
  if (!error || Object.keys(fieldErrors(error)).length > 0) return null;
  return (
    <p role="alert" className="text-alarm">
      {errorMessage(error)}
    </p>
  );
}

function Units() {
  const { preferences, update } = usePreferences();
  const row = "flex flex-wrap items-center justify-between gap-3";
  return (
    <Section title="Units">
      <div className={row}>
        Temperature
        <Choice
          label="Temperature"
          value={preferences.temperatureUnit}
          options={[
            { value: "CELSIUS", label: "°C" },
            { value: "FAHRENHEIT", label: "°F" },
          ]}
          onChange={(temperatureUnit) => update({ temperatureUnit })}
        />
      </div>
      <div className={row}>
        Wind
        <Choice
          label="Wind"
          value={preferences.windSpeedUnit}
          options={[
            { value: "KMH", label: "km/h" },
            { value: "MPH", label: "mph" },
            { value: "MS", label: "m/s" },
          ]}
          onChange={(windSpeedUnit) => update({ windSpeedUnit })}
        />
      </div>
      <div className={row}>
        Clock
        <Choice
          label="Clock"
          value={preferences.use24Hour ? "24" : "12"}
          options={[
            { value: "24", label: "16:00" },
            { value: "12", label: "4 PM" },
          ]}
          onChange={(value) => update({ use24Hour: value === "24" })}
        />
      </div>
    </Section>
  );
}

function Profile({ user }: { user: User }) {
  const queryClient = useQueryClient();
  const queryKey = ["profile", user.id];
  const profile = useQuery({ queryKey, queryFn: getProfile });
  const [username, setUsername] = useState(user.username);
  const [photo, setPhoto] = useState<string>();
  const photoUrl = photo ?? profile.data?.avatarUrl ?? "";

  const save = useMutation({
    mutationFn: async () => {
      if (username.trim() !== user.username) await rename(username.trim());
      if (photoUrl !== (profile.data?.avatarUrl ?? ""))
        await saveAvatar(photoUrl);
    },
    onSuccess: () => {
      toast("Profile saved");
      return queryClient.invalidateQueries({ queryKey });
    },
  });
  const errors = fieldErrors(save.error);

  return (
    <Section title="Profile">
      <div className="flex items-center gap-4">
        <Avatar
          name={user.username}
          url={photoUrl}
          className="size-16 text-2xl"
        />
        <div className="min-w-0">
          <p className="truncate font-medium">{user.email}</p>
          {profile.data && (
            <p className="text-soft">
              Joined{" "}
              {new Date(profile.data.createdAt).toLocaleDateString("en-US", {
                month: "long",
                year: "numeric",
              })}
            </p>
          )}
        </div>
      </div>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <Field
          label="Username"
          value={username}
          onChange={setUsername}
          error={errors.username}
          minLength={3}
          maxLength={50}
          autoComplete="username"
        />
        <Field
          label="Photo link"
          type="url"
          required={false}
          value={photoUrl}
          onChange={setPhoto}
          error={errors.avatarUrl}
          maxLength={500}
          placeholder="https://"
        />
        <Problem error={save.error} />
        <button
          type="submit"
          disabled={save.isPending}
          className="btn btn-quiet"
        >
          Save profile
        </button>
      </form>
    </Section>
  );
}

function Password() {
  const empty = { current: "", next: "" };
  const [form, setForm] = useState(empty);
  const save = useMutation({
    mutationFn: () => changePassword(form.current, form.next),
    onSuccess: () => {
      setForm(empty);
      toast("Password changed. Other devices are signed out.");
    },
  });
  return (
    <Section title="Password">
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          save.mutate();
        }}
      >
        <Field
          label="Current password"
          type="password"
          autoComplete="current-password"
          value={form.current}
          onChange={(current) => setForm({ ...form, current })}
        />
        <Field
          label="New password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          hint="At least 8 characters"
          error={fieldErrors(save.error).newPassword}
          value={form.next}
          onChange={(next) => setForm({ ...form, next })}
        />
        <Problem error={save.error} />
        <button
          type="submit"
          disabled={save.isPending}
          className="btn btn-quiet"
        >
          Change password
        </button>
      </form>
    </Section>
  );
}

function DeleteDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const remove = useMutation({
    mutationFn: () => deleteAccount(password),
    onSuccess: () => {
      session.set(null);
      toast("Account deleted");
      router.push("/");
    },
  });
  return (
    <Dialog title="Delete your account?" onClose={onClose}>
      <p className="mb-4">
        Your saved cities, shares and settings are deleted with it. This can't
        be undone.
      </p>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          remove.mutate();
        }}
      >
        <Field
          label="Enter your password to confirm"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={setPassword}
        />
        <Problem error={remove.error} />
        <button
          type="submit"
          disabled={remove.isPending}
          className="btn w-full bg-alarm text-[#3a0f06] hover:bg-[#ffc9bc]"
        >
          Delete account
        </button>
      </form>
    </Dialog>
  );
}

function Access() {
  const router = useRouter();
  const [deleting, setDeleting] = useState(false);
  const signOut = useMutation({
    mutationFn: signOutEverywhere,
    onSuccess: () => {
      session.set(null);
      toast("Signed out on every device");
      router.push("/");
    },
  });
  return (
    <Section title="Access">
      <p>
        Lost a device or used a shared computer? This signs you out everywhere,
        including here.
      </p>
      <button
        type="button"
        disabled={signOut.isPending}
        onClick={() => signOut.mutate()}
        className="btn btn-quiet"
      >
        Sign out on every device
      </button>
      <Problem error={signOut.error} />
      <div className="pt-4">
        <button
          type="button"
          onClick={() => setDeleting(true)}
          className="font-semibold text-alarm underline underline-offset-4"
        >
          Delete account
        </button>
      </div>
      {deleting && <DeleteDialog onClose={() => setDeleting(false)} />}
    </Section>
  );
}

export default function SettingsPage() {
  const current = session.useValue();
  return (
    <div className="mx-auto min-h-svh max-w-4xl px-5 pt-5 pb-16 sm:px-8">
      <Link
        href="/"
        className="-ml-2 inline-flex items-center gap-1 rounded-lg p-2 hover:bg-lift"
      >
        <Icon name="back" /> Weather
      </Link>
      <h1 className="mt-6 mb-8 text-4xl font-semibold tracking-tight">
        Settings
      </h1>
      <Units />
      {current && (
        <>
          <Profile key={current.user.id} user={current.user} />
          <Password />
          <Access />
        </>
      )}
      {current === null && (
        <Section title="Account">
          <p>
            <Link
              href="/auth/login"
              className="font-semibold underline underline-offset-4"
            >
              Sign in
            </Link>{" "}
            to save cities and keep these units on every device.
          </p>
        </Section>
      )}
    </div>
  );
}
