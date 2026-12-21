import type { Metadata } from "next";
import { UkCabinet } from "@/components/uk/UkCabinet";

export const metadata: Metadata = { title: "Кабинет управляющей компании", robots: { index: false } };

export default function Page() {
  return <UkCabinet />;
}
