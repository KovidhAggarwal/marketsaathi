import { requireUser } from "@/lib/session";
import { COSTS } from "@/lib/plans";
import { ActionButton } from "@/components/ActionButton";
import { LogoConcept } from "@/components/Logo";
import { generateBrandKit } from "@/app/actions";
import { NamePicker } from "./name-picker";

export default async function BrandKitPage() {
  const user = await requireUser();
  const kit = user.brandKit;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold">🎨 Brand Kit</h1>
          <p className="mt-1 text-muted">Your name, logo, colours, fonts and voice: everything that makes you recognisable.</p>
        </div>
        <ActionButton
          action={generateBrandKit}
          cost={COSTS.brandKit}
          pendingText="Designing your brand…"
          variant={kit ? "ghost" : "primary"}
        >
          {kit ? "Regenerate kit" : "Create my brand kit"}
        </ActionButton>
      </header>

      {!kit ? (
        <div className="card p-10 text-center text-muted">
          <p className="text-4xl">🎨</p>
          <p className="mt-3">Click <b>Create my brand kit</b> to get name ideas, logos, colours and fonts made for your product.</p>
        </div>
      ) : (
        <>
          <section className="card p-5">
            <h2 className="font-semibold">1. Choose your brand name</h2>
            <NamePicker ideas={kit.nameIdeas} chosen={user.chosenName} />
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">2. Logo concepts</h2>
            <p className="mt-1 text-sm text-muted">Starting points made from your name and colours. Right-click → save, or get a designer to polish one.</p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {([0, 1, 2] as const).map((v) => (
                <div key={v} className="rounded-xl border border-line p-4">
                  <LogoConcept
                    name={user.chosenName || kit.nameIdeas[0].name}
                    colors={kit.palette.map((c) => c.hex)}
                    variant={v}
                    font={kit.fonts.heading}
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <div className="card p-5">
              <h2 className="font-semibold">3. Colour palette</h2>
              <div className="mt-4 flex overflow-hidden rounded-xl">
                {kit.palette.map((c) => (
                  <div key={c.hex} className="h-20 flex-1" style={{ background: c.hex }} title={c.name} />
                ))}
              </div>
              <ul className="mt-3 grid grid-cols-2 gap-2 text-sm">
                {kit.palette.map((c) => (
                  <li key={c.hex} className="flex items-center gap-2">
                    <span className="h-4 w-4 rounded border border-line" style={{ background: c.hex }} />
                    {c.name} <code className="text-xs text-muted">{c.hex}</code>
                  </li>
                ))}
              </ul>
            </div>
            <div className="card p-5">
              <h2 className="font-semibold">4. Fonts</h2>
              <p className="mt-3 text-sm text-muted">Headings</p>
              <p className="font-display text-3xl font-bold">{kit.fonts.heading}</p>
              <p className="mt-3 text-sm text-muted">Body text</p>
              <p className="text-lg">{kit.fonts.body}: easy to read on phones.</p>
              <p className="mt-3 text-xs text-muted">Both are free on Google Fonts and available in Canva.</p>
            </div>
          </section>

          <section className="card p-5">
            <h2 className="font-semibold">5. How your brand talks</h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="text-sm font-semibold text-ok">✓ Do</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                  {kit.voice.do.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="text-sm font-semibold text-red-700">✗ Don&apos;t</p>
                <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
                  {kit.voice.dont.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
