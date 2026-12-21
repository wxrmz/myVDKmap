import "dotenv/config";
import { prisma } from "@/lib/db";
import { runNotifications } from "@/lib/notify";

if (!process.env.TELEGRAM_BOT_TOKEN) console.log("TELEGRAM_BOT_TOKEN is empty: nothing will be sent");
runNotifications(new Date())
  .then(({ works, issues, meters, digests }) => console.log(`sent: works ${works}, new issues ${issues}, meter reminders ${meters}, digests ${digests}`))
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
