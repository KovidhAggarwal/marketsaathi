"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { startWhatsAppConnect } from "@/app/(app)/connections/actions";

// LIVE WhatsApp Embedded Signup (META_MODE=live). Loads Meta's JS SDK, opens the signup popup with our
// configuration id, collects waba_id + phone_number_id from the popup's message event and the code from
// FB.login, then posts them to /api/connect/whatsapp. Type-checked only until Tech Provider approval.

type FBLoginResponse = { authResponse?: { code?: string } | null };
type FBSdk = {
  init: (o: { appId: string; autoLogAppEvents: boolean; xfbml: boolean; version: string }) => void;
  login: (cb: (r: FBLoginResponse) => void, o: Record<string, unknown>) => void;
};
declare global {
  interface Window {
    FB?: FBSdk;
    fbAsyncInit?: () => void;
  }
}

function loadSdk(appId: string, version: string): Promise<FBSdk> {
  return new Promise((resolve, reject) => {
    if (window.FB) return resolve(window.FB);
    window.fbAsyncInit = () => {
      window.FB!.init({ appId, autoLogAppEvents: true, xfbml: false, version });
      resolve(window.FB!);
    };
    const s = document.createElement("script");
    s.src = "https://connect.facebook.net/en_US/sdk.js";
    s.async = true;
    s.crossOrigin = "anonymous";
    s.onerror = () => reject(new Error("Could not load Facebook. Check your internet."));
    document.body.appendChild(s);
  });
}

export function WhatsAppSignupButton({
  appId,
  configId,
  version,
  coexistence,
  label,
}: {
  appId: string;
  configId: string;
  version: string;
  coexistence: boolean;
  label: string;
}) {
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const router = useRouter();

  async function go() {
    setBusy(true);
    setMsg(null);
    try {
      const start = await startWhatsAppConnect();
      if (!start.ok) throw new Error(start.error);
      const FB = await loadSdk(appId, version);
      const session: { wabaId?: string; phoneNumberId?: string } = {};
      const onMessage = (e: MessageEvent) => {
        if (!/facebook\.com$/.test(new URL(e.origin).hostname)) return;
        try {
          const d = typeof e.data === "string" ? JSON.parse(e.data) : e.data;
          if (d?.type === "WA_EMBEDDED_SIGNUP" && d.data) {
            session.wabaId = d.data.waba_id;
            session.phoneNumberId = d.data.phone_number_id;
          }
        } catch {
          /* other messages from the SDK */
        }
      };
      window.addEventListener("message", onMessage);
      const code = await new Promise<string>((resolve, reject) =>
        FB.login(
          (r) => (r.authResponse?.code ? resolve(r.authResponse.code) : reject(new Error("You closed the WhatsApp window."))),
          {
            config_id: configId,
            response_type: "code",
            override_default_response_type: true,
            extras: { setup: {}, sessionInfoVersion: "3", ...(coexistence ? { featureType: "whatsapp_business_app_onboarding" } : {}) },
          },
        ),
      );
      window.removeEventListener("message", onMessage);
      if (!session.wabaId || !session.phoneNumberId) throw new Error("WhatsApp did not tell us which number you picked. Please try again.");
      const res = await fetch("/api/connect/whatsapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ state: start.state, code, wabaId: session.wabaId, phoneNumberId: session.phoneNumberId, coexistence }),
      });
      const out = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !out.ok) throw new Error(out.error ?? "Could not connect WhatsApp.");
      router.refresh();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Could not connect WhatsApp.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button className="btn btn-primary" disabled={busy} onClick={go}>
        {busy ? "Opening WhatsApp…" : label}
      </button>
      {msg && <p className="mt-2 text-sm text-red-700">{msg}</p>}
    </div>
  );
}
