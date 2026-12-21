import { apiError } from "@/lib/ai/http";
import { currentUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { rateLimit } from "@/lib/rateLimit";

export const houseExists = async (id: string) => !!(await prisma.building.findUnique({ where: { id }, select: { id: true } }));
export const noHouse = () => apiError(404, "Дом не найден");

export async function writer(req: Request, houseId: string) {
  const limited = rateLimit(req, "house-community", 60, 10);
  if (limited) return limited;
  const user = await currentUser();
  if (!user) return apiError(401, "Войдите, чтобы писать соседям");
  if (!(await houseExists(houseId))) return noHouse();
  return user;
}
