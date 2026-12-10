"use client";

import { Construction } from "lucide-react";

import { EmptyState, PageHeader } from "@/components/hse";
import { useT, type TKey } from "@/lib/i18n";

/** Временная заглушка раздела, пока его экран переносится на новый интерфейс. */
export function SectionStub({ title, description }: { title: TKey; description?: TKey }) {
  const t = useT();
  return (
    <>
      <PageHeader title={t(title)} description={description ? t(description) : undefined} />
      <div className="rounded-lg border bg-card shadow-xs">
        <EmptyState icon={Construction} title={t("common.stub.title")} description={t("common.stub.description")} />
      </div>
    </>
  );
}
