"use client";

import { useId, useMemo, useState } from "react";
import { MapPin } from "lucide-react";
import { locationSuggestionsForQuery, normalizeLocation } from "@/lib/locations";

type LocationAutocompleteInputProps = {
  name: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  inputClassName?: string;
};

export function LocationAutocompleteInput({
  name,
  value,
  onChange,
  placeholder = "City, country, or Remote",
  required = false,
  inputClassName = "focus-ring w-full rounded-md border border-line px-3 py-2"
}: LocationAutocompleteInputProps) {
  const listboxId = useId();
  const [focused, setFocused] = useState(false);
  const suggestions = useMemo(() => locationSuggestionsForQuery(value, 10), [value]);

  function chooseLocation(location: string) {
    onChange(location);
    setFocused(false);
  }

  return (
    <div className="relative">
      <MapPin aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
      <input
        name={name}
        value={value}
        required={required}
        onChange={(event) => onChange(event.target.value)}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          onChange(normalizeLocation(value));
          window.setTimeout(() => setFocused(false), 120);
        }}
        placeholder={placeholder}
        role="combobox"
        aria-autocomplete="list"
        aria-controls={listboxId}
        aria-expanded={focused && suggestions.length > 0}
        className={`${inputClassName} pl-9`}
        style={{ paddingLeft: "2.25rem" }}
      />
      {focused && suggestions.length ? (
        <div
          id={listboxId}
          role="listbox"
          className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 max-h-72 overflow-y-auto rounded-2xl border border-white/70 bg-white/94 shadow-2xl shadow-emerald-950/12 backdrop-blur-2xl"
        >
          {suggestions.map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              role="option"
              aria-selected={suggestion === value}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => chooseLocation(suggestion)}
              className="block w-full px-3 py-2 text-left text-sm font-semibold text-slate-700 hover:bg-field"
            >
              {suggestion}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
