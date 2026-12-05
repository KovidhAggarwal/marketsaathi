"use client";

import { useActionState } from "react";
import { onboard } from "../actions";

const FIELDS: {
  name: string;
  label: string;
  placeholder: string;
  required?: boolean;
  textarea?: boolean;
}[] = [
  { name: "ownerName", label: "Your name", placeholder: "e.g. Simran Kaur", required: true },
  { name: "businessName", label: "Business name (leave empty if you don't have one yet)", placeholder: "e.g. Simran's Masale" },
  { name: "product", label: "What do you sell?", placeholder: "e.g. Homemade Punjabi garam masala and pickles", required: true },
  { name: "category", label: "Category", placeholder: "e.g. Spices", required: true },
  { name: "city", label: "Your city", placeholder: "e.g. Ludhiana", required: true },
  { name: "targetCustomer", label: "Who do you think will buy it?", placeholder: "e.g. Working women 25–45 who miss home-style food" },
  { name: "priceRange", label: "Price range", placeholder: "e.g. ₹150–₹400 per pack" },
  { name: "monthlyBudget", label: "Monthly marketing budget", placeholder: "e.g. ₹3,000 (or ₹0, that's fine)" },
  { name: "language", label: "Language for your posts", placeholder: "e.g. Hindi + English, Punjabi" },
  { name: "story", label: "Your story (why did you start?)", placeholder: "e.g. My mother's recipe; everyone at weddings asks for it…", textarea: true },
];

export function OnboardingForm() {
  const [state, action, pending] = useActionState(onboard, null);
  return (
    <form action={action} className="card mt-8 space-y-5 p-6">
      {FIELDS.map((f) => (
        <label key={f.name} className="block">
          <span className="mb-1 block text-sm font-medium">
            {f.label} {f.required && <span className="text-brand">*</span>}
          </span>
          {f.textarea ? (
            <textarea name={f.name} placeholder={f.placeholder} rows={3} className="input" />
          ) : (
            <input
              name={f.name}
              placeholder={f.placeholder}
              required={f.required}
              defaultValue={f.name === "language" ? "Hindi + English" : undefined}
              className="input"
            />
          )}
        </label>
      ))}
      {state && !state.ok && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.error}</p>}
      <button type="submit" disabled={pending} className="btn btn-primary w-full justify-center py-3">
        {pending ? "Building your brand profile…" : "Build my brand profile →"}
      </button>
      <p className="text-center text-xs text-muted">Free. You get 50 credits to start.</p>
    </form>
  );
}
