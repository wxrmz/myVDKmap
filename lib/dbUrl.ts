import path from "node:path";

export function databaseUrl() {
  const url = process.env.DATABASE_URL ?? "file:./dev.db";
  const file = url.replace(/^file:/, "");
  return path.isAbsolute(file) ? url : `file:${path.join(process.cwd(), "prisma", file)}`;
}
