import Link from "next/link";
import { notFound } from "next/navigation";

import { Modal } from "@/components/admin/modal";
import { AdminHeader } from "@/components/admin/rows";
import { BankFields } from "@/components/exercise-bank/bank-fields";
import { BankFilterForm } from "@/components/exercise-bank/bank-filters";
import { BankMedia } from "@/components/exercise-bank/bank-media";
import { ZoneMap } from "@/components/exercise-bank/zone-map";
import { isPlatformAdmin } from "@/lib/admin";
import {
  bankFilterOptions,
  bankFilters,
  bankZones,
  filterBank,
} from "@/lib/exercise-bank/filters";
import { hasOpenQuestion } from "@/lib/exercise-bank/import";
import { bankMediaUrls } from "@/lib/exercise-bank/load";
import { requireUser } from "@/lib/auth";
import { messages } from "@/lib/messages";
import { createClient } from "@/lib/supabase/server";

import { BankImport } from "./bank-import";
import { MediaUpload } from "./media-upload";
import { StatusButton } from "./status-button";

const m = messages.exerciseBank.admin;
const FILTERS = ["all", "review", "approved", "no_media"] as const;
/** Admin only: the exercise bank of the platform (import, check and approve). */
export default async function AdminExerciseBankPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireUser();
  const supabase = await createClient();
  if (!(await isPlatformAdmin(supabase))) notFound();
  const params = await searchParams;
  const status = typeof params.status === "string" ? params.status : undefined;
  const filter = FILTERS.find((f) => f === status) ?? "all";
  const search = bankFilters(params);

  const { data } = await supabase
    .from("bank_exercises")
    .select(
      "id, number, title, kind, phase, target_group, tags, principles, content, media_kind, media_key, media_path, status, version, source_title, source_content",
    )
    .order("number");
  const all = data ?? [];
  const inFilter = (x: (typeof all)[number], f: (typeof FILTERS)[number]) =>
    f === "all" ? true : f === "no_media" ? !x.media_path : x.status === f;
  const byStatus = all.filter((x) => inFilter(x, filter));
  const shown = filterBank(byStatus, search) as typeof all;
  const keys = [
    ...new Set(all.flatMap((x) => (x.media_key ? [x.media_key] : []))),
  ];
  const missing = new Set(
    all.flatMap((x) => (x.media_key && !x.media_path ? [x.media_key] : [])),
  ).size;
  const urls = await bankMediaUrls(
    supabase,
    shown.map((x) => x.media_path),
  );

  return (
    <div className="space-y-4">
      <AdminHeader
        title={m.title}
        intro={m.intro}
        actions={
          <>
            {keys.length > 0 && (
              <Modal
                label={`${m.mediaTitle}${missing ? ` (${missing})` : ""}`}
                title={m.mediaTitle}
                wide
              >
                <MediaUpload
                  keys={keys}
                  numbers={Object.fromEntries(
                    all.flatMap((x) =>
                      x.media_key ? [[x.number, x.media_key]] : [],
                    ),
                  )}
                  missing={missing}
                />
              </Modal>
            )}
            <Modal label={m.importButton} primary wide>
              <BankImport existing={all.map((x) => x.number)} />
            </Modal>
          </>
        }
      />

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-700">
            {m.listTitle(all.length)}
          </h2>
          <nav className="flex gap-1">
            {FILTERS.map((f) => (
              <Link
                key={f}
                href={f === "all" ? "?" : `?status=${f}`}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ring-1 ${f === filter ? "bg-brand text-white ring-brand" : "bg-white text-slate-700 ring-slate-200 hover:bg-slate-50"}`}
              >
                {m.filters[f]} (
                {f === "all"
                  ? all.length
                  : all.filter((x) => inFilter(x, f)).length}
                )
              </Link>
            ))}
          </nav>
        </div>
        {all.length > 0 && (
          <BankFilterForm
            filters={search}
            options={bankFilterOptions(all)}
            hidden={filter === "all" ? {} : { status: filter }}
          />
        )}
        {all.length > 0 && (
          <p className="text-sm text-slate-500">
            {messages.exerciseBank.filters.count(shown.length, byStatus.length)}
          </p>
        )}
        {all.length === 0 ? (
          <p className="rounded-xl bg-white px-3 py-2.5 text-sm text-slate-600 ring-1 ring-slate-200">
            {m.empty}
          </p>
        ) : (
          <ul className="divide-y divide-slate-100 rounded-xl bg-white ring-1 ring-slate-200">
            {shown.map((x) => {
              const content = (x.content ?? {}) as Record<string, unknown>;
              const status = x.status === "approved" ? "approved" : "review";
              return (
                <li key={x.id}>
                  <details>
                    <summary className="flex cursor-pointer flex-col gap-2 px-3 py-2 text-sm sm:flex-row sm:items-center sm:gap-4">
                      <div className="flex min-w-0 flex-1 items-baseline gap-3">
                        <span className="shrink-0 font-mono text-xs text-slate-500">
                          {x.number}
                        </span>
                        <div className="min-w-0">
                          <p className="font-medium">{x.title}</p>
                          <p className="text-xs text-slate-500">
                            {[x.kind, x.phase].filter(Boolean).join(" · ")}
                            {x.media_kind &&
                              ` · ${m.media[x.media_kind]}${x.media_path ? "" : ` (${m.mediaMissing})`}`}
                          </p>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-2 whitespace-nowrap sm:flex-nowrap">
                        {hasOpenQuestion(content) && (
                          <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                            {m.uncertain}
                          </span>
                        )}
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-medium ${status === "approved" ? "bg-green-100 text-green-800" : "bg-slate-100 text-slate-700"}`}
                        >
                          {m.status[status]}
                        </span>
                        {x.source_content !== null &&
                          (x.title !== x.source_title ||
                            JSON.stringify(x.content) !==
                              JSON.stringify(x.source_content)) && (
                            <span className="rounded bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800">
                              {m.edited}
                            </span>
                          )}
                        <Link
                          href={`/admin/exercise-bank/${x.number}/edit`}
                          className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 ring-1 ring-slate-300 hover:bg-slate-100"
                        >
                          {m.edit}
                        </Link>
                        <StatusButton id={x.id} status={status} />
                      </div>
                    </summary>
                    <div className="space-y-3 border-t border-slate-200 px-4 py-3">
                      {x.media_path && (
                        <BankMedia
                          kind={x.media_kind}
                          url={urls.get(x.media_path) ?? null}
                          alt={x.title}
                          className="max-h-80 max-w-xl"
                        />
                      )}
                      <div className="flex flex-col gap-6 md:flex-row">
                        <div className="min-w-0 flex-1">
                          <BankFields content={content} />
                        </div>
                        {bankZones(x).length > 0 && (
                          <ZoneMap
                            zones={bankZones(x)}
                            className="w-36 shrink-0"
                          />
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {m.version(x.version)}
                        {x.tags.length > 0 &&
                          ` · ${x.tags.map((t) => `#${t}`).join(" ")}`}
                      </p>
                    </div>
                  </details>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
