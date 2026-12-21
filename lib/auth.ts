import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { cookies, headers } from "next/headers";
import type { User } from "@/prisma/generated/client";
import { z } from "zod";
import { prisma } from "@/lib/db";

const scryptAsync = promisify(scrypt) as (password: string, salt: string, keylen: number) => Promise<Buffer>;
const KEY_LENGTH = 64;
const SESSION_COOKIE = "vdk_session";
const SESSION_DAYS = 30;

const email = z.string({ error: "Укажите почту" }).trim().toLowerCase().pipe(z.email("Проверьте адрес почты").max(200, "Слишком длинная почта"));
export const PasswordSchema = z
  .string({ error: "Укажите пароль" })
  .min(8, "Пароль — не короче 8 символов")
  .max(200, "Пароль — не длиннее 200 символов");
export const NameSchema = z.string({ error: "Укажите имя" }).trim().min(1, "Укажите имя").max(80, "Имя — не длиннее 80 символов");

export const RegisterSchema = z.object({ email, password: PasswordSchema, name: NameSchema });
export const LoginSchema = z.object({ email, password: z.string({ error: "Укажите пароль" }).min(1, "Укажите пароль").max(200) });

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = await scryptAsync(password, salt, KEY_LENGTH);
  return `scrypt$${salt}$${hash.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [scheme, salt, hex] = stored.split("$");
  if (scheme !== "scrypt" || !salt || !hex) return false;
  const expected = Buffer.from(hex, "hex");
  if (expected.length !== KEY_LENGTH) return false;
  return timingSafeEqual(expected, await scryptAsync(password, salt, KEY_LENGTH));
}

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

export async function startSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await prisma.session.create({ data: { id: sha256(token), userId, expiresAt } });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: (await headers()).get("x-forwarded-proto") === "https",
    path: "/",
    expires: expiresAt,
  });
}

export async function currentUser(): Promise<User | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({ where: { id: sha256(token) }, include: { user: true } });
  if (!session || session.expiresAt.getTime() < Date.now()) return null;
  return session.user;
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await prisma.session.deleteMany({ where: { id: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

export const publicUser = (u: User) => ({
  id: u.id,
  email: u.email,
  name: u.name,
  phone: u.phone,
  verified: u.verified,
  esia: u.esiaId !== null,
  hasPassword: u.passwordHash !== null,
  role: u.role,
  managementCompanyId: u.managementCompanyId,
});
export type PublicUser = ReturnType<typeof publicUser>;
