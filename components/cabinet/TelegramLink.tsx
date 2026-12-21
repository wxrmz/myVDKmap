"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api } from "@/components/flows/api";
import { DEFAULT_SETTINGS, updateCabinet } from "@/lib/cabinet";

const BOT = process.env.NEXT_PUBLIC_TELEGRAM_BOT;
const button = "h-10 self-start rounded-xl";

export function TelegramLink() {
  const [linked, setLinked] = useState<boolean | null>(null);
  const [code, setCode] = useState<{ code: string; minutes: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!BOT) return;
    const check = () => api<{ linked: boolean }>("/api/telegram/link").then((r) => r && setLinked(r.linked));
    check();
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, []);

  if (!BOT) return <p className="text-sm text-muted-foreground">Telegram-бот пока не подключён.</p>;
  if (linked === null) return null;

  async function start() {
    setBusy(true);
    const res = await api<{ code: string; minutes: number }>("/api/telegram/link", { method: "POST" });
    setBusy(false);
    if (!res) return;
    setCode(res);
    updateCabinet((c) => {
      const s = c.settings ?? DEFAULT_SETTINGS;
      return { ...c, settings: { ...s, notify: { ...s.notify, telegram: true }, updatedAt: Date.now() } };
    });
  }

  async function unlink() {
    setBusy(true);
    const res = await api<{ linked: boolean }>("/api/telegram/link", { method: "DELETE" });
    setBusy(false);
    if (!res) return;
    setLinked(false);
    setCode(null);
  }

  const spinner = busy && <Loader2 className="animate-spin" />;

  if (linked)
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">Telegram привязан: бот пишет о домах, на которые вы подписаны, и напоминает о показаниях.</p>
        <Button variant="outline" className={button} disabled={busy} onClick={unlink}>
          {spinner} Отвязать Telegram
        </Button>
      </div>
    );

  if (code)
    return (
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Откройте бота и нажмите «Старт» — код подставится сам. Или отправьте боту <span className="font-mono font-semibold text-foreground">/start {code.code}</span>. Код
          действует {code.minutes} минут.
        </p>
        <Button asChild variant="outline" className={button}>
          <a href={`https://t.me/${BOT}?start=${code.code}`} target="_blank" rel="noreferrer">
            Открыть бота
          </a>
        </Button>
      </div>
    );

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-muted-foreground">Привяжите Telegram: бот будет писать об отключениях и работах у ваших домов и присылать утреннюю сводку.</p>
      <Button variant="outline" className={button} disabled={busy} onClick={start}>
        {spinner} Привязать Telegram
      </Button>
    </div>
  );
}
