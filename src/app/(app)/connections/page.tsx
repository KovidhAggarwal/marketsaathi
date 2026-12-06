import { requireUser } from "@/lib/session";
import { getAutopilot } from "@/lib/store/autopilot";
import { ActionButton } from "@/components/ActionButton";
import { CONNECTIONS } from "@/connectors";
import { formatIst } from "@/connectors/ist";
import { connectSimulated, disconnect } from "./actions";

export default async function ConnectionsPage() {
  const user = await requireUser();
  const state = await getAutopilot(user.id);
  const byKey = new Map(state.publishing.connections.map((c) => [c.key, c]));
  const connected = CONNECTIONS.filter((c) => byKey.get(c.key)?.status === "connected").length;

  return (
    <div className="space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold">🔌 Connections</h1>
        <p className="mt-1 text-muted">
          The accounts your agent posts to, replies from and runs ads on. {connected} of {CONNECTIONS.length} connected.
        </p>
      </header>

      <div className="rounded-lg border border-accent/40 bg-accent/10 px-4 py-3 text-sm">
        <b>Practice mode.</b> For now, &ldquo;Connect&rdquo; links a <b>simulated</b> account so you can see exactly what
        your agent will do. Nothing is really posted and no money is spent. Real login with Instagram, Facebook, WhatsApp
        and Google opens once those platforms approve MarketSaathi.
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {CONNECTIONS.map((c) => {
          const conn = byKey.get(c.key);
          const isOn = conn?.status === "connected";
          return (
            <div key={c.key} className="card flex flex-col gap-3 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="text-3xl" aria-hidden>
                    {c.icon}
                  </span>
                  <div>
                    <p className="font-semibold">{c.label}</p>
                    {isOn ? (
                      <p className="text-sm text-ok">
                        ● Connected{conn.simulated ? " (simulated)" : ""} · {conn.handle}
                      </p>
                    ) : (
                      <p className="text-sm text-muted">○ Not connected</p>
                    )}
                  </div>
                </div>
              </div>
              <p className="text-sm">{c.usedFor}</p>
              {isOn && conn.connectedAt && (
                <p className="text-xs text-muted">Since {formatIst(conn.connectedAt)}</p>
              )}
              <div className="mt-auto flex flex-wrap items-center gap-2">
                {isOn ? (
                  <ActionButton action={disconnect.bind(null, c.key)} variant="ghost" pendingText="Disconnecting…">
                    Disconnect
                  </ActionButton>
                ) : (
                  <ActionButton action={connectSimulated.bind(null, c.key)} pendingText="Connecting…">
                    Connect (simulated)
                  </ActionButton>
                )}
              </div>
              <details className="text-xs text-muted">
                <summary className="cursor-pointer">What&apos;s needed for the real connection?</summary>
                <p className="mt-1">{c.approval}</p>
              </details>
            </div>
          );
        })}
      </div>
    </div>
  );
}
