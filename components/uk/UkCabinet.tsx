"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, LogOut } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { CabinetSection, Empty } from "@/components/cabinet/shared";
import { api } from "@/components/flows/api";
import { FlowHeader } from "@/components/flows/FlowHeader";
import { IssueStatusBadge } from "@/components/panel/badges";
import type { PublicUser } from "@/lib/auth";
import { issueHref } from "@/lib/nav";
import { clearSession, setSessionUser, useSession } from "@/lib/session";
import type { UkIssueDTO } from "@/lib/ukAccess";
import { cn, dayLabel, vlDay } from "@/lib/utils";

type Company = { id: string; name: string };
type Filter = "open" | "overdue" | "resolved";
const FILTERS: { id: Filter; label: string; test: (i: UkIssueDTO) => boolean }[] = [
  { id: "open", label: "Открытые", test: (i) => i.status !== "resolved" },
  { id: "overdue", label: "Просроченные", test: (i) => i.overdue },
  { id: "resolved", label: "Решённые", test: (i) => i.status === "resolved" },
];

const DemoBadge = () => <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">демо</span>;

export function UkCabinet() {
  const session = useSession();
  return (
    <div className="flex flex-col gap-5 p-4 md:p-6">
      <FlowHeader title="Кабинет управляющей компании" description="Демо: компания вымышленная и отвечает только на примеры жалоб. Ответы видны на странице жалобы." />
      {session.status === "loading" ? (
        <Skeleton className="h-48 w-full rounded-2xl" />
      ) : session.status === "user" && session.user.role === "uk" ? (
        <Issues user={session.user} />
      ) : (
        <DemoSignIn />
      )}
    </div>
  );
}

function DemoSignIn() {
  const [companies, setCompanies] = useState<Company[] | null>(null);
  const [picked, setPicked] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<Company[]>("/api/uk/demo").then((c) => setCompanies(c ?? []));
  }, []);

  async function signIn() {
    setBusy(true);
    const res = await api<{ user: PublicUser }>("/api/uk/demo", { body: { companyId: picked } });
    setBusy(false);
    if (res) setSessionUser(res.user);
  }

  return (
    <section className="panel-box mx-auto flex w-full max-w-md flex-col gap-4 p-5 animate-in fade-in duration-200">
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-semibold">Войти как управляющая компания</h2>
        <p className="text-sm text-muted-foreground">
          Вы войдёте как диспетчер вымышленной компании и сможете ответить на примеры жалоб. Настоящие компании здесь не отвечают. Если вы сейчас в кабинете жителя, из него выйдет.
        </p>
      </div>
      {companies === null ? (
        <Skeleton className="h-32 w-full rounded-xl" />
      ) : (
        <div role="radiogroup" aria-label="Демо-компании" className="flex flex-col gap-1.5">
          {companies.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={picked === c.id}
              onClick={() => setPicked(c.id)}
              className={cn(
                "flex items-center gap-2 rounded-xl px-3 py-2 text-left text-sm ring-1 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                picked === c.id ? "bg-foreground text-background ring-foreground" : "bg-card ring-border hover:bg-muted",
              )}
            >
              <span className="min-w-0 flex-1 font-medium">{c.name}</span>
            </button>
          ))}
        </div>
      )}
      <Button className="h-12 rounded-xl text-base" onClick={signIn} disabled={busy || !picked}>
        {busy && <Loader2 className="animate-spin" />}
        Войти как УК
        <DemoBadge />
      </Button>
    </section>
  );
}

function Issues({ user }: { user: PublicUser }) {
  const [issues, setIssues] = useState<UkIssueDTO[] | null>(null);
  const [filter, setFilter] = useState<Filter>("open");
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(() => api<UkIssueDTO[]>("/api/uk/issues").then((r) => setIssues(r ?? [])), []);
  useEffect(() => {
    load();
  }, [load]);

  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
    clearSession();
  }

  const shown = issues?.filter(FILTERS.find((f) => f.id === filter)!.test) ?? [];
  return (
    <>
      <section className="panel-box flex items-center gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="truncate font-semibold">{user.name}</span>
          <DemoBadge />
        </div>
        <Button variant="outline" className="h-10 rounded-xl" onClick={logout}>
          <LogOut /> <span className="max-sm:sr-only">Выйти</span>
        </Button>
      </section>

      <nav aria-label="Фильтр жалоб" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:mx-0 md:px-0">
        {FILTERS.map((f) => {
          const count = issues?.filter(f.test).length;
          return (
            <button
              key={f.id}
              type="button"
              aria-current={filter === f.id ? "true" : undefined}
              onClick={() => setFilter(f.id)}
              className={cn(
                "h-9 shrink-0 rounded-full px-3.5 text-sm font-medium ring-1 transition-colors",
                filter === f.id ? "bg-foreground text-background ring-foreground" : "bg-card ring-border",
              )}
            >
              {f.label}
              {count ? <span className="ml-1.5 opacity-70">{count}</span> : null}
            </button>
          );
        })}
      </nav>

      <CabinetSection title="Жалобы по вашим домам">
        {issues === null ? (
          <Skeleton className="h-32 w-full rounded-xl" />
        ) : shown.length === 0 ? (
          <Empty>Здесь пусто.</Empty>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {shown.map((i) => (
              <li key={i.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <IssueStatusBadge status={i.status} />
                  {i.overdue && <span className="text-xs font-medium text-coral">Срок прошёл</span>}
                  <span className="text-xs text-muted-foreground">{dayLabel(i.createdAt)}</span>
                </div>
                <Link href={issueHref(i.id)} prefetch={false} className="font-medium underline-offset-4 hover:underline">
                  {i.title}
                </Link>
                <p className="text-sm text-muted-foreground">
                  {i.address}
                  {i.reports > 1 && ` · сообщений: ${i.reports}`}
                  {i.supports > 0 && ` · касается ещё ${i.supports}`}
                  {i.replies > 0 && ` · ответов: ${i.replies}`}
                  {i.dueAt && ` · обещали до ${dayLabel(i.dueAt)}`}
                </p>
                {open === i.id ? (
                  <AnswerForm
                    issue={i}
                    onDone={() => {
                      setOpen(null);
                      load();
                    }}
                  />
                ) : (
                  <Button variant="outline" size="sm" className="self-start rounded-full" onClick={() => setOpen(i.id)}>
                    Ответить
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </CabinetSection>
    </>
  );
}

const STATUS_CHOICES: { id: "" | "in_progress" | "resolved"; label: string }[] = [
  { id: "", label: "Не менять" },
  { id: "in_progress", label: "В работе" },
  { id: "resolved", label: "Решена" },
];

function AnswerForm({ issue, onDone }: { issue: UkIssueDTO; onDone: () => void }) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<(typeof STATUS_CHOICES)[number]["id"]>("");
  const [due, setDue] = useState(issue.dueAt ? vlDay(issue.dueAt) : "");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await api<{ ok: true }>(`/api/issues/${encodeURIComponent(issue.id)}/replies`, {
      body: { text, status: status || undefined, dueAt: due || null },
    });
    setBusy(false);
    if (!res) return;
    toast.success("Ответ опубликован");
    onDone();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-xl bg-muted/50 p-3 ring-1 ring-border">
      <Textarea value={text} onChange={(e) => setText(e.target.value)} placeholder="Что делаете и когда" maxLength={2000} required aria-label="Ответ жителям" />
      <div role="radiogroup" aria-label="Статус" className="flex flex-wrap gap-2">
        {STATUS_CHOICES.map((s) => (
          <button
            key={s.id}
            type="button"
            role="radio"
            aria-checked={status === s.id}
            onClick={() => setStatus(s.id)}
            className={cn(
              "h-8 rounded-full px-3 text-sm font-medium ring-1 transition-colors",
              status === s.id ? "bg-foreground text-background ring-foreground" : "bg-card ring-border",
            )}
          >
            {s.label}
          </button>
        ))}
      </div>
      <label className="flex flex-col gap-1 text-sm">
        Срок
        <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} className="max-w-48" />
      </label>
      <div className="flex gap-2">
        <Button type="submit" size="sm" className="rounded-full" disabled={busy || !text.trim()}>
          {busy && <Loader2 className="animate-spin" />}
          Отправить
        </Button>
        <Button type="button" variant="ghost" size="sm" className="rounded-full" onClick={onDone} disabled={busy}>
          Отмена
        </Button>
      </div>
    </form>
  );
}
