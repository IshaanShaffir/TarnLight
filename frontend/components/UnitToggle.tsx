"use client";

import { usePreferences } from "@/lib/usePreferences";

export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <fieldset className="flex rounded-full bg-[rgb(6_14_24/0.5)] p-1">
      <legend className="sr-only">{label}</legend>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className={`min-w-10 rounded-full px-3 py-1.5 font-medium transition-colors ${option.value === value ? "bg-ink text-[#14202a]" : "hover:bg-lift"}`}
        >
          {option.label}
        </button>
      ))}
    </fieldset>
  );
}

export function UnitToggle() {
  const { preferences, update } = usePreferences();
  return (
    <Choice
      label="Temperature unit"
      value={preferences.temperatureUnit}
      options={[
        { value: "CELSIUS", label: "°C" },
        { value: "FAHRENHEIT", label: "°F" },
      ]}
      onChange={(temperatureUnit) => update({ temperatureUnit })}
    />
  );
}
