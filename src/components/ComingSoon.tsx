import { PageHeader } from "@/components/ui/PageHeader";
import { EmptyState } from "@/components/ui/EmptyState";

export function ComingSoon({ title, icon, owner, text }: { title: string; icon: string; owner: string; text: string }) {
  return (
    <div className="space-y-7">
      <PageHeader title={title} />
      <EmptyState icon="sparkle" title="Coming soon">
        <span aria-hidden="true" className="mb-2 block text-2xl">
          {icon}
        </span>
        {text}
        <span className="mt-2 block text-xs text-subtle">Being built by the &ldquo;{owner}&rdquo; module.</span>
      </EmptyState>
    </div>
  );
}
