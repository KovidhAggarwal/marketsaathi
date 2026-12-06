"use client";

import { useActionState } from "react";
import { onboard } from "../actions";
import { Icon } from "@/components/ui/Icon";

type F = {
  name: string;
  label: string;
  placeholder: string;
  required?: boolean;
  textarea?: boolean;
  half?: boolean;
  hint?: string;
};

// Same fields and names as before, grouped into small sections so the form feels shorter.
const SECTIONS: { title: string; hint: string; fields: F[] }[] = [
  {
    title: "About you",
    hint: "So we know who we're working with.",
    fields: [
      { name: "ownerName", label: "Your name", placeholder: "e.g. Simran Kaur", required: true, half: true },
      { name: "businessName", label: "Business name", placeholder: "e.g. Simran's Masale", half: true, hint: "Leave empty if you don't have one yet." },
    ],
  },
  {
    title: "Your product",
    hint: "In your own words. Any language is fine.",
    fields: [
      { name: "product", label: "What do you sell?", placeholder: "e.g. Homemade Punjabi garam masala and pickles", required: true },
      { name: "category", label: "Category", placeholder: "e.g. Spices", required: true, half: true },
      { name: "city", label: "Your city", placeholder: "e.g. Ludhiana", required: true, half: true },
      { name: "priceRange", label: "Price range", placeholder: "e.g. ₹150–₹400 per pack", half: true },
      { name: "monthlyBudget", label: "Monthly marketing budget", placeholder: "e.g. ₹3,000 (or ₹0, that's fine)", half: true },
    ],
  },
  {
    title: "Your customers",
    hint: "A guess is fine. We'll sharpen it together.",
    fields: [
      { name: "targetCustomer", label: "Who do you think will buy it?", placeholder: "e.g. Working women 25–45 who miss home-style food" },
      { name: "language", label: "Language for your posts", placeholder: "e.g. Hindi + English, Punjabi" },
    ],
  },
  {
    title: "Your story",
    hint: "People buy from people. This becomes your brand voice.",
    fields: [
      { name: "story", label: "Why did you start?", placeholder: "e.g. My mother's recipe; everyone at weddings asks for it…", textarea: true },
    ],
  },
];

export function OnboardingForm() {
  const [state, action, pending] = useActionState(onboard, null);
  return (
    <form action={action} className="card overflow-hidden">
      {SECTIONS.map((sec, i) => (
        <fieldset key={sec.title} className="border-b border-line px-5 py-6 sm:px-7">
          <legend className="contents">
            <span className="flex items-center gap-3">
              <span className="tabular flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-foreground text-[11px] font-semibold text-white">
                {i + 1}
              </span>
              <span className="text-[15px] font-semibold tracking-[-0.01em] text-foreground">{sec.title}</span>
            </span>
          </legend>
          <p className="ml-9 mt-0.5 text-[13px] text-muted">{sec.hint}</p>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {sec.fields.map((f) => (
              <label key={f.name} className={`block ${f.half ? "" : "sm:col-span-2"}`}>
                <span className="mb-1.5 flex items-baseline gap-1 text-sm font-medium text-ink-2">
                  {f.label}
                  {f.required && <span className="text-brand" aria-hidden="true">*</span>}
                </span>
                {f.textarea ? (
                  <textarea name={f.name} placeholder={f.placeholder} rows={3} className="input resize-y" />
                ) : (
                  <input
                    name={f.name}
                    placeholder={f.placeholder}
                    required={f.required}
                    defaultValue={f.name === "language" ? "Hindi + English" : undefined}
                    className="input"
                  />
                )}
                {f.hint && <span className="mt-1.5 block text-xs text-muted">{f.hint}</span>}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
      <div className="space-y-3 bg-surface-2/50 px-5 py-6 sm:px-7">
        {state && !state.ok && (
          <p className="flex gap-2 rounded-xl bg-danger-soft p-3 text-sm text-danger">
            <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
            {state.error}
          </p>
        )}
        <button type="submit" disabled={pending} className="btn btn-primary btn-lg w-full">
          {pending ? (
            <>
              <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white" />
              Building your brand profile…
            </>
          ) : (
            <>
              Build my brand profile
              <Icon name="arrowRight" size={17} />
            </>
          )}
        </button>
        <p className="text-center text-xs text-muted">Free. You get 50 credits to start. No card needed.</p>
      </div>
    </form>
  );
}
