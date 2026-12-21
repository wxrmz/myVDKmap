import type { Metadata } from "next";
import { FlowHeader } from "@/components/flows/FlowHeader";
import { UkRating } from "@/components/panel/UkRating";
import { getUkRating } from "@/lib/ukRating";

export const metadata: Metadata = { title: "Рейтинг управляющих компаний", description: "Как управляющие компании отвечают на заявки жителей на этом сайте." };
export const dynamic = "force-dynamic";

export default async function Page() {
  return (
    <div className="flex flex-col gap-6 p-4 md:p-6">
      <FlowHeader title="Рейтинг управляющих компаний" description="Сколько заявок решено и как быстро отвечают." backHref="/" />
      <UkRating rows={await getUkRating()} />
    </div>
  );
}
