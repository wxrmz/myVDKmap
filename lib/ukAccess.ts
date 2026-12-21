import type { User } from "@/prisma/generated/client";
import type { IssueStatus } from "@/lib/types";

export const canAnswer = (
  user: Pick<User, "role" | "managementCompanyId">,
  companyIsDemo: boolean,
  issue: { companyId: string | null | undefined; isExample: boolean },
) =>
  user.role === "uk" &&
  user.managementCompanyId !== null &&
  (companyIsDemo ? issue.isExample : !issue.isExample && user.managementCompanyId === (issue.companyId ?? null));

export const dueAtFromDay = (day: string) => new Date(`${day}T23:59:59+10:00`);

export interface UkIssueDTO {
  id: string;
  title: string;
  status: IssueStatus;
  address: string;
  createdAt: string;
  dueAt: string | null;
  overdue: boolean;
  supports: number;
  reports: number;
  replies: number;
}

export interface IssueRepliesDTO {
  status: IssueStatus;
  dueAt: string | null;
  replies: { id: string; text: string; status: IssueStatus | null; createdAt: string; company: string | null }[];
}

export const isOverdue = (dueAt: Date | string | null, status: string, now = Date.now()) =>
  dueAt !== null && status !== "resolved" && new Date(dueAt).getTime() < now;
