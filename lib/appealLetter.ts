import { plural } from "@/lib/health";
import { issueHref } from "@/lib/nav";
import type { IssueDTO } from "@/lib/types";
import { dayLabel } from "@/lib/utils";

type LetterIssue = Pick<IssueDTO, "id" | "title" | "description" | "address" | "lat" | "lng" | "createdAt" | "reports" | "supports" | "photoUrl">;

export function appealLetter(i: LetterIssue, origin: string) {
  const place = i.address ?? `точка на карте ${i.lat.toFixed(5)}, ${i.lng.toFixed(5)}`;
  const residents = 1 + i.supports;
  const photo = i.photoUrl && new URL(i.photoUrl, origin).href;
  const body = [
    "Здравствуйте!",
    "",
    `Пишу о проблеме: ${i.title}.`,
    `Адрес: ${place}.`,
    "",
    i.description,
    "",
    `Проблема отмечена на карте ${dayLabel(i.createdAt)}`,
    ...(residents > 1 ? [`Её подтверждают ${residents} ${plural(residents, ["житель", "жителя", "жителей"])}.`] : []),
    `Страница проблемы: ${new URL(issueHref(i.id), origin).href}`,
    ...(photo ? [`Фото: ${photo}`] : []),
    "",
    "Прошу устранить проблему и ответить, что сделано или когда это планируется.",
    "",
    "С уважением,",
    "житель",
  ].join("\n");
  return { subject: `${i.title} — ${place}`, body };
}
