"use client";

import { useEffect, useState } from "react";
import { api } from "@/components/flows/api";
import { ISSUE_STATUS_LABELS } from "@/lib/types";
import { isOverdue, type IssueRepliesDTO } from "@/lib/ukAccess";
import { cn, dayLabel } from "@/lib/utils";

export function IssueReplies({ issueId }: { issueId: string }) {
  const [data, setData] = useState<IssueRepliesDTO | null>(null);
  useEffect(() => {
    api<IssueRepliesDTO>(`/api/issues/${encodeURIComponent(issueId)}/replies`).then(setData);
  }, [issueId]);

  if (!data || (data.replies.length === 0 && !data.dueAt)) return null;
  const overdue = isOverdue(data.dueAt, data.status);
  return (
    <section className="panel-box flex flex-col gap-3 animate-in fade-in duration-200">
      <h2 className="font-semibold">Ответ управляющей компании</h2>
      {data.dueAt && (
        <p className={cn("text-sm font-medium", overdue && "text-coral")}>
          Обещали до {dayLabel(data.dueAt)}
          {overdue && " — срок прошёл"}
        </p>
      )}
      {data.replies.map((r) => (
        <div key={r.id} className="flex flex-col gap-1 border-t border-border pt-3 first-of-type:border-0 first-of-type:pt-0">
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{r.company ?? "Управляющая компания"}</span>
            <span className="rounded-full bg-muted px-2 py-0.5">демо</span>
            {dayLabel(r.createdAt)}
            {r.status && ` · ${ISSUE_STATUS_LABELS[r.status]}`}
          </p>
          <p className="text-sm whitespace-pre-wrap">{r.text}</p>
        </div>
      ))}
    </section>
  );
}
