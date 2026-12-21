"use client";

import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeftRight, ChevronRight, ExternalLink, ReceiptRussianRuble, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useCabinet, useHouseSummaries } from "@/components/cabinet/shared";
import { useMapScene } from "@/components/map/MapContext";
import { ExampleBadge, IssueStatusBadge } from "@/components/panel/badges";
import { CloseButton } from "@/components/panel/CloseButton";
import { SearchBox } from "@/components/search/SearchBox";
import { plural } from "@/lib/health";
import { breadcrumbs, compareHref, complexHref, complexLabel, issueHref } from "@/lib/nav";
import { ISSUE_CATEGORY_LABELS, ISSUE_KIND_LABELS, WORK_KIND_LABELS, type BuildingPassportDTO } from "@/lib/types";
import { monthLabel, rub } from "@/lib/utils";
import { SaveHouseButton } from "./CabinetButtons";
import { HealthRing } from "./HealthRing";
import { houseHistory } from "./houseHistory";
import { Section } from "./Section";
import { ShareButton } from "./ShareButton";

const HistoryChart = dynamic(() => import("./HistoryChart"), { ssr: false });

const GIS_HOUSES = "https://dom.gosuslugi.ru/#!/houses";
const CAP_FUND = `https://yandex.ru/search/?text=${encodeURIComponent("Фонд капитального ремонта многоквартирных домов Приморского края")}`;

const DAY = 86_400_000;
function daysAgo(iso: string) {
  const n = Math.floor((Date.now() - new Date(iso).getTime()) / DAY);
  if (n <= 0) return "сегодня";
  if (n === 1) return "вчера";
  return `${n} ${plural(n, ["день", "дня", "дней"])} назад`;
}

const day = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });

const external = "inline-flex items-center gap-1.5 text-sm font-medium underline-offset-4 hover:underline";

export function HousePassport({ passport }: { passport: BuildingPassportDTO }) {
  const { building: b, openIssues, resolvedIssues, works, bills, health } = passport;
  const router = useRouter();
  const [comparing, setComparing] = useState(false);
  const history = useMemo(() => houseHistory([...openIssues, ...resolvedIssues], works, new Date()), [openIssues, resolvedIssues, works]);
  useMapScene({
    level: "house",
    districtId: b.district?.id,
    complexId: b.complexId ?? undefined,
    buildingId: b.id,
    buildings: [{ id: b.id, lat: b.lat, lng: b.lng }],
  });
  const crumbs = breadcrumbs({ district: b.district, complex: b.complex ?? undefined });
  const facts: [string, React.ReactNode][] = [];
  if (b.floors !== null) facts.push(["Этажей", b.floors]);
  if (b.yearBuilt !== null) facts.push(["Год постройки", b.yearBuilt]);
  if (b.wallMaterial) facts.push(["Стены", b.wallMaterial]);
  if (b.apartments !== null) facts.push(["Квартир", b.apartments]);
  if (b.areaM2 !== null) facts.push(["Площадь", `${b.areaM2.toLocaleString("ru-RU")} м²`]);
  if (b.condition)
    facts.push([
      "Состояние",
      <span key="s" className={b.condition === "Исправный" ? undefined : "text-coral"}>
        {b.condition.toLocaleLowerCase("ru")}
      </span>,
    ]);
  if (b.complex && b.district)
    facts.push([
      "ЖК",
      <Link key="c" href={complexHref(b.district.id, b.complex.id)} prefetch className="underline-offset-4 hover:underline">
        {complexLabel(b.complex.name)}
      </Link>,
    ]);
  if (b.microdistrict) facts.push(["Микрорайон", b.microdistrict.name]);
  const mc = b.managementCompany;
  const q = `?building=${encodeURIComponent(b.id)}`;

  return (
    <div className="flex flex-col gap-4 p-4 animate-in fade-in duration-300">
      <header className="relative flex flex-col gap-3 pr-8">
        <CloseButton href={crumbs.at(-1)?.href ?? "/"} label="Закрыть дом" />
        <h1 className="text-2xl font-semibold tracking-tight">{b.address}</h1>
        <div className="flex items-center gap-2">
          <SaveHouseButton buildingId={b.id} />
          <ShareButton title={b.address} />
          <Button
            variant="outline"
            size="icon"
            aria-label="Сравнить с другим домом"
            aria-expanded={comparing}
            onClick={() => setComparing((v) => !v)}
            className="size-10 rounded-full"
          >
            <ArrowLeftRight />
          </Button>
        </div>
        {comparing && (
          <div className="flex flex-col gap-1.5">
            <p className="text-sm text-muted-foreground">С каким домом сравнить?</p>
            <SearchBox inputId="compare-house" autoFocus onSelect={(r) => r.id !== b.id && router.push(compareHref(b.id, r.id))} />
            <SavedToCompare id={b.id} />
          </div>
        )}
      </header>

      <Section title="Здоровье дома">
        <HealthRing health={health} />
      </Section>

      <Section title="О доме">
        {facts.length ? (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            {facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="font-medium">{v}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-sm text-muted-foreground">Сведений о доме пока нет.</p>
        )}
        {facts.length > 0 && (
          <p className="text-xs text-muted-foreground">Этажи, год и стены — по OpenStreetMap; площадь и состояние — по ГИС ЖКХ.</p>
        )}
      </Section>

      <Section title="Управляющая компания">
        {mc ? (
          <p className="text-sm">
            <span className="font-medium">{mc.name}</span>
            {mc.ogrn && <span className="text-muted-foreground"> · ОГРН {mc.ogrn}</span>}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">
            {b.condition || b.areaM2 !== null
              ? "По ГИС ЖКХ управляющая компания у дома не выбрана."
              : "В реестре ГИС ЖКХ мы этот дом не нашли."}
          </p>
        )}
        <p className="text-sm text-muted-foreground">Лицензию, договор и отчёты компании ищите в ГИС ЖКХ по адресу «{b.address}».</p>
        <a href={GIS_HOUSES} target="_blank" rel="noopener noreferrer" className={external}>
          Найти дом в ГИС ЖКХ <ExternalLink className="size-3.5" />
        </a>
      </Section>

      <Section title="Капремонт">
        {(b.lastCapRepairYear !== null || b.nextCapRepair !== null) && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            {b.lastCapRepairYear !== null && (
              <>
                <dt className="text-muted-foreground">Последний</dt>
                <dd className="font-medium">{b.lastCapRepairYear}</dd>
              </>
            )}
            {b.nextCapRepair !== null && (
              <>
                <dt className="text-muted-foreground">Следующий по плану</dt>
                <dd className="font-medium">{b.nextCapRepair}</dd>
              </>
            )}
          </dl>
        )}
        <p className="text-sm text-muted-foreground">График и взносы — у Фонда капитального ремонта Приморского края.</p>
        <a href={CAP_FUND} target="_blank" rel="noopener noreferrer" className={external}>
          Фонд капремонта Приморья <ExternalLink className="size-3.5" />
        </a>
      </Section>

      <Section title="Проблемы">
        {openIssues.length ? (
          <ul className="-mx-1 flex flex-col gap-1">
            {openIssues.map((i) => (
              <li key={i.id}>
                <Link href={issueHref(i.id)} prefetch className="flex items-start gap-2.5 rounded-xl px-1 py-2.5 transition-colors hover:bg-muted">
                  <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-coral" />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="font-medium">{i.title}</span>
                    {i.description !== i.title && <span className="line-clamp-2 text-sm text-muted-foreground">{i.description}</span>}
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      {ISSUE_KIND_LABELS[i.kind]} · {ISSUE_CATEGORY_LABELS[i.category]}
                      <IssueStatusBadge status={i.status} />
                      {i.isExample && <ExampleBadge />}
                      {daysAgo(i.createdAt)}
                      {i.supports > 0 && <span>· поддержали {i.supports}</span>}
                    </span>
                  </span>
                  {i.photoUrl && (
                    <Image
                      src={i.photoUrl}
                      alt=""
                      width={112}
                      height={112}
                      unoptimized={!i.photoUrl.startsWith("/api/")}
                      className="size-14 shrink-0 rounded-lg bg-muted object-cover ring-1 ring-border"
                    />
                  )}
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Открытых проблем нет.</p>
        )}
        {resolvedIssues.length > 0 && (
          <details className="group text-sm">
            <summary className="cursor-pointer list-none font-medium text-turquoise [&::-webkit-details-marker]:hidden">
              Архив: решено {resolvedIssues.length} {plural(resolvedIssues.length, ["проблема", "проблемы", "проблем"])}
              <ChevronRight className="ml-1 inline size-4 transition-transform duration-200 group-open:rotate-90" />
            </summary>
            <ul className="-mx-1 mt-1 flex flex-col">
              {resolvedIssues.map((i) => (
                <li key={i.id}>
                  <Link href={issueHref(i.id)} prefetch className="flex flex-col rounded-xl px-1 py-2 transition-colors hover:bg-muted">
                    <span className="text-muted-foreground line-through decoration-muted-foreground/40">{i.title}</span>
                    <span className="text-xs text-muted-foreground">
                      {ISSUE_CATEGORY_LABELS[i.category]} · {i.closedByResidents ? "решено по отзывам жителей" : "решено"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        )}
      </Section>

      <Section
        title="Что меняется рядом"
        action={
          <Link href={`/changes${q}`} prefetch className="text-sm font-medium text-muted-foreground hover:text-foreground">
            Подробнее
          </Link>
        }
      >
        {works.length ? (
          <ul className="flex flex-col gap-3">
            {works.map((w) => (
              <li key={w.id} className="flex flex-col gap-1">
                <span className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className="size-2 rounded-full bg-work" />
                  {WORK_KIND_LABELS[w.kind]} · {day(w.startDate)}
                  {w.endDate && ` – ${day(w.endDate)}`}
                  {w.affectsBuilding && <span className="rounded-full bg-work/20 px-2 py-0.5 text-foreground">ваш дом</span>}
                </span>
                <span className="text-sm font-medium">{w.title}</span>
                <span className="line-clamp-3 text-sm text-muted-foreground">{w.plainSummary}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Рядом с домом работ не запланировано.</p>
        )}
      </Section>

      {history && (
        <Section title="История дома">
          <div className="h-40" role="img" aria-label={history.map((h) => `${h.label}: проблем ${h.issues}, работ ${h.works}`).join("; ")}>
            <HistoryChart data={history} />
          </div>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {history.some((h) => h.issues) && (
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-coral" /> проблемы, о которых сообщили
              </span>
            )}
            {history.some((h) => h.works) && (
              <span className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-work" /> работы рядом, по дате начала
              </span>
            )}
          </p>
        </Section>
      )}

      <Section title="Квитанции">
        {bills.length ? (
          <ul className="flex flex-col gap-1.5 text-sm">
            {bills.map((bill) => (
              <li key={bill.id} className="flex justify-between">
                <span>{monthLabel(bill.period)}</span>
                <span className="font-medium tabular-nums">{rub(bill.total)}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Квитанций пока нет — загрузите свою, мы объясним каждую строку.</p>
        )}
      </Section>
      <div className="flex flex-col gap-2">
        <Button asChild className="h-11 rounded-xl">
          <Link href={`/report${q}`} prefetch>
            <TriangleAlert /> Сообщить о проблеме
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-11 rounded-xl">
          <Link href={`/bill${q}`} prefetch>
            <ReceiptRussianRuble /> Разобрать квитанцию
          </Link>
        </Button>
      </div>

    </div>
  );
}

function SavedToCompare({ id }: { id: string }) {
  const { houses } = useCabinet();
  const summaries = useHouseSummaries(houses.filter((h) => h !== id));
  if (!summaries?.length) return null;
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs text-muted-foreground">Или один из ваших домов:</p>
      <ul className="flex flex-wrap gap-2">
        {summaries.map((h) => (
          <li key={h.id}>
            <Link href={compareHref(id, h.id)} prefetch className="block max-w-60 truncate rounded-full border px-3 py-1 text-sm transition-colors duration-150 hover:bg-muted">
              {h.address}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
