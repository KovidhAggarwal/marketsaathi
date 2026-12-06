import { requireUser } from "@/lib/session";
import { COSTS } from "@/lib/plans";
import { ActionButton } from "@/components/ActionButton";
import { LogoConcept } from "@/components/Logo";
import { generateBrandKit } from "@/app/actions";
import { NamePicker } from "./name-picker";
import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";
import { Icon } from "@/components/ui/Icon";

function StepTitle({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <h2 className="flex items-center gap-2.5 text-base font-semibold tracking-[-0.01em] text-foreground">
      <span className="tabular flex h-6 w-6 items-center justify-center rounded-full bg-foreground text-[11px] font-semibold text-white">
        {n}
      </span>
      {children}
    </h2>
  );
}

export default async function BrandKitPage() {
  const user = await requireUser();
  const kit = user.brandKit;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Your brand"
        title="Brand Kit"
        description="Your name, logo, colours, fonts and voice: everything that makes you recognisable."
        actions={
          <ActionButton
            action={generateBrandKit}
            cost={COSTS.brandKit}
            pendingText="Designing your brand…"
            variant={kit ? "ghost" : "primary"}
          >
            {kit ? "Regenerate kit" : "Create my brand kit"}
          </ActionButton>
        }
      />

      {!kit ? (
        <EmptyState icon="palette" tone="brand" title="No brand kit yet">
          Tap <b className="text-foreground">Create my brand kit</b> to get name ideas, logos, colours and fonts made for your product.
        </EmptyState>
      ) : (
        <>
          <section className="card p-5 sm:p-6">
            <StepTitle n={1}>Choose your brand name</StepTitle>
            <NamePicker ideas={kit.nameIdeas} chosen={user.chosenName} />
          </section>

          <section className="card p-5 sm:p-6">
            <StepTitle n={2}>Logo concepts</StepTitle>
            <p className="mt-1 text-sm text-muted">Starting points made from your name and colours. Right-click → save, or get a designer to polish one.</p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
              {([0, 1, 2] as const).map((v) => (
                <div key={v} className="rounded-xl border border-line bg-surface-2/40 p-4">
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
            <div className="card p-5 sm:p-6">
              <StepTitle n={3}>Colour palette</StepTitle>
              <div className="mt-4 flex overflow-hidden rounded-xl">
                {kit.palette.map((c) => (
                  <div key={c.hex} className="h-20 flex-1" style={{ background: c.hex }} title={c.name} />
                ))}
              </div>
              <ul className="mt-3 grid grid-cols-2 gap-2 text-sm">
                {kit.palette.map((c) => (
                  <li key={c.hex} className="flex items-center gap-2">
                    <span className="h-4 w-4 rounded border border-line" style={{ background: c.hex }} />
                    {c.name} <code className="tabular text-xs text-muted">{c.hex}</code>
                  </li>
                ))}
              </ul>
            </div>
            <div className="card p-5 sm:p-6">
              <StepTitle n={4}>Fonts</StepTitle>
              <p className="mt-3 text-sm text-muted">Headings</p>
              <p className="text-3xl font-bold text-foreground" style={{ fontFamily: `"${kit.fonts.heading}", var(--font-display)` }}>{kit.fonts.heading}</p>
              <p className="mt-3 text-sm text-muted">Body text</p>
              <p className="text-lg">{kit.fonts.body}: easy to read on phones.</p>
              <p className="mt-3 text-xs text-muted">Both are free on Google Fonts and available in Canva.</p>
            </div>
          </section>

          <section className="card p-5 sm:p-6">
            <StepTitle n={5}>How your brand talks</StepTitle>
            <div className="mt-3 grid gap-4 sm:grid-cols-2">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-semibold text-ok"><Icon name="check" size={15} strokeWidth={2.25} /> Do</p>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-ink-2 marker:text-ok">
                  {kit.voice.do.map((x) => (
                    <li key={x}>{x}</li>
                  ))}
                </ul>
              </div>
              <div>
                <p className="flex items-center gap-1.5 text-sm font-semibold text-danger"><Icon name="x" size={15} /> Don&apos;t</p>
                <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm text-ink-2 marker:text-danger">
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
