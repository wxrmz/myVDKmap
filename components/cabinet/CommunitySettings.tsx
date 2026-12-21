"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/components/flows/api";
import type { PublicUser } from "@/lib/auth";
import { DEFAULT_SETTINGS, FONT_SCALES, updateCabinet, type CabinetSettings } from "@/lib/cabinet";
import { clearSession, setSessionUser, useSession } from "@/lib/session";
import { plural } from "@/lib/health";
import { cn, dayLabel } from "@/lib/utils";
import { CabinetSection, Empty, useHouseSummaries, useCabinet } from "./shared";
import { TelegramLink } from "./TelegramLink";

const pill = (on: boolean) =>
  cn("h-9 rounded-full px-3.5 text-sm font-medium ring-1 transition-colors", on ? "bg-foreground text-background ring-foreground" : "bg-card ring-border hover:bg-muted");

type Post = { id: string; text: string; createdAt: string; mine: boolean };
type Poll = { id: string; question: string; options: string[]; counts: number[]; total: number; myVote: number | null; mine: boolean; createdAt: string };
type Contact = { id: string; label: string; value: string; confirms: number; confirmedByMe: boolean; mine: boolean };
type Board = { posts: Post[]; polls: Poll[]; contacts: Contact[] };

function useBoard(houseId: string | undefined) {
  const [board, setBoard] = useState<Board & { houseId: string }>();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!houseId) return;
    let live = true;
    const base = `/api/houses/${encodeURIComponent(houseId)}`;
    Promise.all([
      api<{ posts: Post[] }>(`${base}/posts`),
      api<{ polls: Poll[] }>(`${base}/polls`),
      api<{ contacts: Contact[] }>(`${base}/contacts`),
    ]).then(([a, b, c]) => {
      if (live) setBoard({ houseId, posts: a?.posts ?? [], polls: b?.polls ?? [], contacts: c?.contacts ?? [] });
    });
    return () => {
      live = false;
    };
  }, [houseId, tick]);
  return { board: board?.houseId === houseId ? board : undefined, reload: () => setTick((t) => t + 1) };
}

const SignIn = () => (
  <p className="text-sm text-muted-foreground">
    <Link href="/me" className="font-medium text-foreground underline underline-offset-4">
      Войдите, чтобы писать
    </Link>
  </p>
);

export function CommunitySection() {
  const { houses } = useCabinet();
  const summaries = useHouseSummaries(houses);
  const signedIn = useSession().status === "user";
  const [picked, setPicked] = useState<string>();
  const [text, setText] = useState("");
  const [question, setQuestion] = useState("");
  const [options, setOptions] = useState(["", ""]);
  const [label, setLabel] = useState("");
  const [value, setValue] = useState("");
  const houseId = picked && houses.includes(picked) ? picked : houses[0];
  const { board, reload } = useBoard(houseId);

  if (!houseId)
    return (
      <CabinetSection title="Соседи">
        <Empty>
          Сначала сохраните свой дом: откройте его на{" "}
          <Link href="/" prefetch className="font-medium text-foreground underline underline-offset-4">
            карте
          </Link>{" "}
          и нажмите «Сохранить дом».
        </Empty>
      </CabinetSection>
    );

  const address = (id: string) => summaries?.find((h) => h.id === id)?.address ?? "Дом";
  const base = `/api/houses/${encodeURIComponent(houseId)}`;
  const send = async (url: string, init: { method?: string; body?: unknown }) => {
    const ok = (await api(`${base}${url}`, init)) !== null;
    if (ok) reload();
    return ok;
  };
  const filled = options.map((o) => o.trim()).filter(Boolean);
  const loading = (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" /> Загружаем…
    </p>
  );

  return (
    <>
      {houses.length > 1 && (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Дом">
          {houses.map((h) => (
            <button key={h} type="button" role="radio" aria-checked={h === houseId} onClick={() => setPicked(h)} className={pill(h === houseId)}>
              {address(h)}
            </button>
          ))}
        </div>
      )}
      <CabinetSection title="Доска дома">
        {signedIn ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (text.trim() && (await send("/posts", { body: { text } }))) setText("");
            }}
            className="flex flex-col gap-2"
          >
            <Textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={2000}
              rows={3}
              placeholder="Например: в субботу в 11:00 убираем двор, присоединяйтесь"
              aria-label="Текст объявления"
              className="text-base"
            />
            <Button type="submit" className="h-10 self-start rounded-xl" disabled={!text.trim()}>
              Опубликовать
            </Button>
          </form>
        ) : (
          <SignIn />
        )}
        {!board ? (
          loading
        ) : board.posts.length ? (
          <ul className="flex flex-col divide-y divide-border">
            {board.posts.map((p) => (
              <li key={p.id} className="flex items-start gap-3 py-2.5">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <p className="text-sm whitespace-pre-wrap">{p.text}</p>
                  <span className="text-xs text-muted-foreground">
                    {p.mine ? "Вы" : "Сосед"} · {dayLabel(p.createdAt)}
                  </span>
                </div>
                {p.mine && (
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label="Удалить объявление"
                    onClick={() => send(`/posts?post=${encodeURIComponent(p.id)}`, { method: "DELETE" })}
                    className="rounded-full"
                  >
                    <Trash2 />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Объявлений пока нет.</Empty>
        )}
      </CabinetSection>

      <CabinetSection title="Опросы дома">
        <p className="text-xs text-muted-foreground">Это не официальное собрание собственников — просто узнать мнение соседей.</p>
        {signedIn ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await send("/polls", { body: { question, options: filled } })) {
                setQuestion("");
                setOptions(["", ""]);
              }
            }}
            className="flex flex-col gap-2"
          >
            <Input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} placeholder="Вопрос, например: ставим шлагбаум?" aria-label="Вопрос" className="h-11" />
            {options.map((o, i) => (
              <Input
                key={i}
                value={o}
                onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))}
                maxLength={80}
                placeholder={`Вариант ${i + 1}`}
                aria-label={`Вариант ${i + 1}`}
                className="h-10"
              />
            ))}
            <div className="flex flex-wrap gap-2">
              {options.length < 6 && (
                <Button type="button" variant="outline" className="h-10 rounded-xl" onClick={() => setOptions([...options, ""])}>
                  Ещё вариант
                </Button>
              )}
              <Button type="submit" className="h-10 rounded-xl" disabled={!question.trim() || filled.length < 2}>
                Создать опрос
              </Button>
            </div>
          </form>
        ) : (
          <SignIn />
        )}
        {!board ? (
          loading
        ) : board.polls.length ? (
          <ul className="flex flex-col gap-4">
            {board.polls.map((p) => (
              <li key={p.id} className="flex flex-col gap-2">
                <p className="font-medium">{p.question}</p>
                {p.options.map((o, i) => (
                  <button
                    key={i}
                    type="button"
                    disabled={!signedIn}
                    aria-pressed={p.myVote === i}
                    onClick={() => send(`/polls/${encodeURIComponent(p.id)}/vote`, { body: { option: i } })}
                    className={cn("relative overflow-hidden rounded-xl px-3 py-2 text-left text-sm ring-1 ring-border", p.myVote === i && "ring-2 ring-foreground", signedIn && "hover:bg-muted")}
                  >
                    <span className="absolute inset-y-0 left-0 bg-muted" style={{ width: `${p.total ? (p.counts[i] / p.total) * 100 : 0}%` }} aria-hidden />
                    <span className="relative flex justify-between gap-3">
                      <span>{o}</span>
                      <span className="tabular-nums text-muted-foreground">{p.counts[i]}</span>
                    </span>
                  </button>
                ))}
                <span className="text-xs text-muted-foreground">
                  {p.total} {plural(p.total, ["голос", "голоса", "голосов"])}
                  {p.myVote !== null && " · ваш голос можно поменять"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Опросов пока нет.</Empty>
        )}
      </CabinetSection>

      <CabinetSection title="Контакты дома">
        <p className="text-xs text-muted-foreground">Добавляют жители. Проверяйте сами.</p>
        {signedIn ? (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await send("/contacts", { body: { label, value } })) {
                setLabel("");
                setValue("");
              }
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <Input value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} placeholder="Диспетчерская" aria-label="Чей контакт" className="h-10" />
            <Input value={value} onChange={(e) => setValue(e.target.value)} maxLength={120} placeholder="Телефон или ссылка" aria-label="Контакт" className="h-10" />
            <Button type="submit" className="h-10 rounded-xl" disabled={!label.trim() || !value.trim()}>
              Добавить
            </Button>
          </form>
        ) : (
          <SignIn />
        )}
        {!board ? (
          loading
        ) : board.contacts.length ? (
          <ul className="flex flex-col divide-y divide-border">
            {board.contacts.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-sm font-medium">{c.label}</span>
                  <span className="text-sm break-words">{c.value}</span>
                  <span className={cn("text-xs", c.confirms ? "text-turquoise" : "text-muted-foreground")}>
                    подтвердили {c.confirms} {plural(c.confirms, ["сосед", "соседа", "соседей"])}
                  </span>
                </div>
                {signedIn && (
                  <Button
                    variant="outline"
                    aria-pressed={c.confirmedByMe}
                    onClick={() => send(`/contacts/${encodeURIComponent(c.id)}/confirm`, {})}
                    className={cn("h-9 rounded-full", c.confirmedByMe && "border-turquoise text-turquoise")}
                  >
                    {c.confirmedByMe ? <Check /> : null} Подтвердить
                  </Button>
                )}
                {c.mine && (
                  <Button
                    variant="outline"
                    size="icon-sm"
                    aria-label="Удалить контакт"
                    onClick={() => send(`/contacts?contact=${encodeURIComponent(c.id)}`, { method: "DELETE" })}
                    className="rounded-full"
                  >
                    <Trash2 />
                  </Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <Empty>Контактов пока нет.</Empty>
        )}
      </CabinetSection>
    </>
  );
}

const SCALE_LABELS = ["Обычный", "Крупнее", "Самый крупный"];
const NOTIFY: { key: keyof CabinetSettings["notify"]; label: string }[] = [
  { key: "email", label: "На почту" },
  { key: "telegram", label: "В Telegram" },
  { key: "works", label: "О работах у моих домов" },
  { key: "issues", label: "О моих обращениях" },
];

const setSettings = (patch: Partial<Omit<CabinetSettings, "updatedAt">>) =>
  updateCabinet((c) => ({ ...c, settings: { ...(c.settings ?? DEFAULT_SETTINGS), ...patch, updatedAt: Date.now() } }));

export function SettingsSection({ user }: { user: PublicUser }) {
  const settings = useCabinet().settings ?? DEFAULT_SETTINGS;
  const [name, setName] = useState(user.name);
  const [phone, setPhone] = useState(user.phone ?? "");
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  async function patch(what: string, body: object, done: string) {
    setBusy(what);
    const res = await api<{ user: PublicUser }>("/api/auth/me", { method: "PATCH", body });
    setBusy(null);
    if (!res) return false;
    setSessionUser(res.user);
    toast.success(done);
    return true;
  }

  async function esia(method: "POST" | "DELETE") {
    setBusy("esia");
    const res = await api<{ user: PublicUser }>("/api/auth/esia/demo", { method });
    setBusy(null);
    if (res) setSessionUser(res.user);
  }

  async function remove() {
    setBusy("delete");
    const res = await api<{ ok: true }>("/api/auth/me", { method: "DELETE" });
    setBusy(null);
    if (!res) return;
    clearSession();
    toast.success("Аккаунт удалён");
  }

  const spinner = (what: string) => busy === what && <Loader2 className="animate-spin" />;

  return (
    <>
      <CabinetSection title="Внешний вид">
        <p className="text-sm text-muted-foreground">Размер шрифта</p>
        <div role="radiogroup" aria-label="Размер шрифта" className="flex flex-wrap gap-2">
          {FONT_SCALES.map((s, i) => (
            <button key={s} type="button" role="radio" aria-checked={settings.fontScale === s} onClick={() => setSettings({ fontScale: s })} className={pill(settings.fontScale === s)}>
              {SCALE_LABELS[i]}
            </button>
          ))}
        </div>
      </CabinetSection>

      <CabinetSection title="Уведомления">
        <div className="flex flex-col gap-2.5">
          {NOTIFY.map((n) => (
            <label key={n.key} className="flex items-center gap-3 text-sm">
              <input
                type="checkbox"
                checked={settings.notify[n.key]}
                onChange={(e) => setSettings({ notify: { ...settings.notify, [n.key]: e.target.checked } })}
                className="size-4 accent-foreground"
              />
              {n.label}
            </label>
          ))}
        </div>
        <label className="flex items-center gap-3 text-sm">
          Напоминать о показаниях до
          <Input
            type="number"
            min={1}
            max={28}
            value={settings.meterDay}
            onChange={(e) => {
              const d = Math.round(Number(e.target.value));
              if (d >= 1 && d <= 28) setSettings({ meterDay: d });
            }}
            className="h-9 w-20"
          />
          числа
        </label>
        <TelegramLink />
      </CabinetSection>

      <CabinetSection title="Профиль">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            patch("profile", { name, phone }, "Профиль сохранён");
          }}
          className="flex flex-col gap-3"
        >
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Имя
            <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} className="h-11" />
          </label>
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Телефон
            <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={30} placeholder="+7" className="h-11" />
          </label>
          <Button type="submit" variant="outline" className="h-10 self-start rounded-xl" disabled={busy !== null}>
            {spinner("profile")} Сохранить
          </Button>
        </form>
      </CabinetSection>

      <CabinetSection title="Госуслуги">
        <p className="text-sm text-muted-foreground">
          {user.esia ? "Аккаунт привязан к Госуслугам (демо)." : "Привяжите Госуслуги, чтобы подтвердить, что вы житель (демо)."}
        </p>
        <Button variant="outline" className="h-10 self-start rounded-xl" disabled={busy !== null} onClick={() => esia(user.esia ? "DELETE" : "POST")}>
          {spinner("esia")} {user.esia ? "Отвязать" : "Привязать"}
        </Button>
      </CabinetSection>

      <CabinetSection title="Пароль">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await patch("password", { password: { current: user.hasPassword ? current : undefined, next } }, "Пароль изменён")) {
              setCurrent("");
              setNext("");
            }
          }}
          className="flex flex-col gap-3"
        >
          {user.hasPassword && (
            <label className="flex flex-col gap-1.5 text-sm font-medium">
              Текущий пароль
              <Input type="password" value={current} onChange={(e) => setCurrent(e.target.value)} required autoComplete="current-password" className="h-11" />
            </label>
          )}
          <label className="flex flex-col gap-1.5 text-sm font-medium">
            Новый пароль
            <Input type="password" value={next} onChange={(e) => setNext(e.target.value)} required minLength={8} autoComplete="new-password" className="h-11" />
            <span className="text-xs font-normal text-muted-foreground">Не короче 8 символов</span>
          </label>
          <Button type="submit" variant="outline" className="h-10 self-start rounded-xl" disabled={busy !== null}>
            {spinner("password")} {user.hasPassword ? "Сменить пароль" : "Задать пароль"}
          </Button>
        </form>
      </CabinetSection>

      <CabinetSection title="Удалить аккаунт">
        <p className="text-sm text-muted-foreground">Удалим профиль и данные кабинета с сервера. Вернуть их будет нельзя.</p>
        <Dialog>
          <DialogTrigger asChild>
            <Button variant="outline" className="h-10 self-start rounded-xl text-destructive">
              Удалить аккаунт
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogTitle>Удалить аккаунт?</DialogTitle>
            <DialogDescription>Профиль, сохранённые дома, обращения, квитанции и показания удалятся насовсем.</DialogDescription>
            <DialogFooter>
              <DialogClose asChild>
                <Button variant="outline" className="h-10 rounded-xl">
                  Отмена
                </Button>
              </DialogClose>
              <Button variant="destructive" className="h-10 rounded-xl" onClick={remove} disabled={busy !== null}>
                {spinner("delete")} Удалить насовсем
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CabinetSection>
    </>
  );
}
