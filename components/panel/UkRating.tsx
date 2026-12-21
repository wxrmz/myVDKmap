import { plural } from "@/lib/health";
import type { UkRatingRow } from "@/lib/ukRating";

const days = (n: number) => (n < 1 ? "меньше дня" : `${Math.round(n)} ${plural(Math.round(n), ["день", "дня", "дней"])}`);

export function UkRating({ rows }: { rows: UkRatingRow[] }) {
  return (
    <section className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">
        Считаем только по заявкам жителей на этом сайте, примеры не учитываем. Какой дом какая компания обслуживает — по ГИС ЖКХ.
      </p>
      {rows.length === 0 && <p className="text-sm text-muted-foreground">Жители пока не писали о домах с известной управляющей компанией.</p>}
      <ol className="flex flex-col gap-2">
        {rows.map((r) => (
          <li key={r.id} className="panel-box flex flex-col gap-2 p-3">
            <h2 className="min-w-0 font-semibold">{r.name}</h2>
            {r.stats ? (
              <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-sm sm:grid-cols-4">
                <div><dt className="text-xs text-muted-foreground">Заявок</dt><dd>{r.total}</dd></div>
                <div><dt className="text-xs text-muted-foreground">Решено</dt><dd>{Math.round(r.stats.resolvedShare * 100)}%</dd></div>
                <div><dt className="text-xs text-muted-foreground">Первый ответ</dt><dd>{r.stats.medianReplyDays === null ? "не отвечали" : days(r.stats.medianReplyDays)}</dd></div>
                <div>
                  <dt className="text-xs text-muted-foreground">Просрочено</dt>
                  <dd className={r.stats.overdue ? "text-coral" : undefined}>{r.stats.overdue}</dd>
                </div>
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">
                Мало данных: {r.total} {plural(r.total, ["заявка", "заявки", "заявок"])}
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
