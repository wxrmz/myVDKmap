"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Copy, House, ImagePlus, Loader2, Mail, MapPin } from "lucide-react";
import { toast } from "sonner";
import { api, readPhoto } from "@/components/flows/api";
import { useMapScene } from "@/components/map/MapContext";
import { SupportButton } from "@/components/house/CabinetButtons";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { appealLetter } from "@/lib/appealLetter";
import { plural } from "@/lib/health";
import { houseHref, issueHref } from "@/lib/nav";
import { useSession } from "@/lib/session";
import { ISSUE_CATEGORY_LABELS, ISSUE_KIND_LABELS, type IssueDTO } from "@/lib/types";
import { cn, dayLabel } from "@/lib/utils";
import { ExampleBadge, IssueStatusBadge } from "./badges";
import { CloseButton } from "./CloseButton";
import { IssueReplies } from "./IssueReplies";
import { IssueVotes, type IssueVotesState } from "./IssueVotes";

const MAX_PHOTO = 6 * 1024 * 1024;

export function IssuePanel({
  issue: i,
  authority,
  districtId,
  votes,
  origin,
}: {
  issue: IssueDTO;
  authority: string | null;
  districtId?: string;
  votes: IssueVotesState;
  origin: string;
}) {
  useMapScene({
    level: "house",
    districtId,
    focus: { lat: i.lat, lng: i.lng },
    buildingId: i.buildingId ?? undefined,
    buildings: i.buildingId ? [{ id: i.buildingId, lat: i.lat, lng: i.lng }] : [],
  });
  const letter = appealLetter(i, origin);

  return (
    <div className="flex flex-col gap-4 p-4 animate-in fade-in duration-300">
      <header className="relative flex flex-col gap-2 pr-8">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className={cn("rounded-full px-2.5 py-0.5 font-medium", i.kind === "accident" ? "bg-coral text-white" : "bg-coral/15 text-coral")}>
            {ISSUE_KIND_LABELS[i.kind]}
          </span>
          <span className="rounded-full px-2.5 py-0.5 ring-1 ring-border">{ISSUE_CATEGORY_LABELS[i.category]}</span>
          <IssueStatusBadge status={i.status} />
          {i.isExample && <ExampleBadge />}
          {i.closedByResidents && <span className="text-xs text-muted-foreground">по отзывам жителей</span>}
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">{i.title}</h1>
        <p className="text-sm text-muted-foreground">
          Отмечено {dayLabel(i.createdAt)}
          {i.reports > 1 && ` · Сообщили ${i.reports} ${plural(i.reports, ["раз", "раза", "раз"])}`}
        </p>
        {i.duplicateOfId && (
          <p className="text-sm">
            Это повтор.{" "}
            <Link href={issueHref(i.duplicateOfId)} prefetch className="font-medium underline underline-offset-4">
              Открыть первое сообщение
            </Link>
          </p>
        )}
        <CloseButton href={i.buildingId ? houseHref(i.buildingId) : "/"} label="Закрыть обращение" />
      </header>

      {i.afterPhotoUrl ? (
        <div className="grid grid-cols-2 gap-2">
          {i.photoUrl && (
            <figure className="flex flex-col gap-1">
              <Image
                src={i.photoUrl}
                alt="Фото до"
                width={400}
                height={300}
                unoptimized={!i.photoUrl.startsWith("/api/")}
                className="aspect-[4/3] w-full rounded-2xl bg-muted object-cover ring-1 ring-border"
              />
              <figcaption className="text-sm text-muted-foreground">До</figcaption>
            </figure>
          )}
          <figure className={cn("flex flex-col gap-1", !i.photoUrl && "col-span-2")}>
            <Image
              src={i.afterPhotoUrl}
              alt="Фото после"
              width={400}
              height={300}
              unoptimized
              className="aspect-[4/3] w-full rounded-2xl bg-muted object-cover ring-1 ring-border"
            />
            <figcaption className="text-sm text-muted-foreground">После</figcaption>
          </figure>
        </div>
      ) : (
        i.photoUrl && (
          <Image
            src={i.photoUrl}
            alt="Фото проблемы"
            width={800}
            height={600}
            unoptimized={!i.photoUrl.startsWith("/api/")}
            className="max-h-80 w-full rounded-2xl bg-muted object-contain ring-1 ring-border"
          />
        )
      )}
      {i.status === "resolved" && !i.afterPhotoUrl && <AfterPhotoButton issueId={i.id} />}

      <section className="panel-box flex flex-col gap-2">
        <h2 className="font-semibold">Что случилось</h2>
        <p className="whitespace-pre-wrap">{i.description}</p>
      </section>

      <section className="panel-box flex items-center gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted ring-1 ring-border">
          {i.buildingId ? <House className="size-4" /> : <MapPin className="size-4" />}
        </span>
        {i.buildingId ? (
          <Link href={houseHref(i.buildingId)} prefetch className="min-w-0 flex-1 font-medium underline-offset-4 hover:underline">
            {i.address ?? "Дом"}
          </Link>
        ) : (
          <span className="min-w-0 flex-1 font-medium">
            Точка на карте ({i.lat.toFixed(5)}, {i.lng.toFixed(5)})
          </span>
        )}
      </section>

      {i.status !== "resolved" && (
        <section className="panel-box flex flex-col gap-2">
          <h2 className="font-semibold">Вас это тоже касается?</h2>
          {i.supports > 0 && <p className="text-sm text-muted-foreground">Уже отметились: {i.supports}.</p>}
          <SupportButton issueId={i.id} supports={i.supports} />
        </section>
      )}

      {(i.status !== "resolved" || i.closedByResidents) && (
        <IssueVotes key={i.status} issueId={i.id} closed={i.closedByResidents} initial={votes} />
      )}

      <IssueReplies key={`replies-${i.status}`} issueId={i.id} />

      <Accordion type="single" collapsible className="panel-box py-0">
        <AccordionItem value="appeal" className="border-0">
          <AccordionTrigger>Письмо-обращение{authority && ` · ${authority}`}</AccordionTrigger>
          <AccordionContent className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">Отправьте его туда, где проблему могут решить: в управляющую компанию, администрацию или на Госуслуги.</p>
            <p className="text-sm whitespace-pre-wrap">{letter.body}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                variant="outline"
                className="h-11 rounded-xl"
                onClick={() =>
                  navigator.clipboard.writeText(letter.body).then(
                    () => toast.success("Письмо скопировано"),
                    () => toast.error("Не получилось скопировать. Выделите текст и скопируйте вручную"),
                  )
                }
              >
                <Copy /> Скопировать
              </Button>
              <Button asChild variant="outline" className="h-11 rounded-xl">
                <a href={`mailto:?subject=${encodeURIComponent(letter.subject)}&body=${encodeURIComponent(letter.body)}`}>
                  <Mail /> Отправить по почте
                </a>
              </Button>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </div>
  );
}

function AfterPhotoButton({ issueId }: { issueId: string }) {
  const session = useSession();
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  if (session.status !== "user") return null;

  async function pick(file: File | undefined) {
    if (!file) return;
    if (!file.type.startsWith("image/") || file.type === "image/svg+xml") return toast.error("Нужна фотография: JPG, PNG, WebP или HEIC");
    if (file.size > MAX_PHOTO) return toast.error("Фото больше 6 МБ. Выберите поменьше");
    setBusy(true);
    const res = await api<{ afterPhotoUrl: string }>(`/api/issues/${encodeURIComponent(issueId)}/after-photo`, { body: { photo: await readPhoto(file) } });
    setBusy(false);
    if (!res) return;
    toast.success("Фото «после» добавлено");
    router.refresh();
  }

  return (
    <>
      <Button variant="outline" className="h-11 self-start rounded-xl" disabled={busy} onClick={() => fileRef.current?.click()}>
        {busy ? <Loader2 className="animate-spin" /> : <ImagePlus />} Добавить фото после
      </Button>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
    </>
  );
}
