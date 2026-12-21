import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { HouseCompare } from "@/components/house/HouseCompare";
import { prisma } from "@/lib/db";
import { compareHref, houseHref } from "@/lib/nav";
import { getBuilding } from "@/lib/queries";

type Params = Promise<{ id: string; other: string }>;

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { id, other } = await params;
  const found = await prisma.building.findMany({ where: { id: { in: [id, other] } }, select: { id: true, address: true } });
  const name = (x: string) => found.find((b) => b.id === x)?.address;
  return name(id) && name(other) ? { title: `${name(id)} и ${name(other)}`, description: `Сравнение домов ${name(id)} и ${name(other)}.` } : {};
}

export default async function Page({ params }: { params: Params }) {
  const { id, other } = await params;
  const [a, b] = await Promise.all([getBuilding(id), getBuilding(other)]);
  if (!a || !b) notFound();
  if (a.building.id === b.building.id) redirect(houseHref(a.building.id));
  if (a.building.id !== id || b.building.id !== other) redirect(compareHref(a.building.id, b.building.id));
  return <HouseCompare key={`${id}-${other}`} a={a} b={b} />;
}
