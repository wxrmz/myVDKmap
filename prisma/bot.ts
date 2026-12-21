import "dotenv/config";
import { prisma } from "@/lib/db";
import { runNotifications } from "@/lib/notify";
import { botApi } from "@/lib/telegram";
import { handleUpdate, pollOnce } from "@/lib/telegramBot";

const POLL_S = 25;
const NOTIFY_MS = 15 * 60_000;
const RETRY_MS = 5_000;

let running = true;
const stop = () => {
  if (!running) process.exit(130);
  running = false;
  console.log("stopping after the current poll; Ctrl+C again to quit now");
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function notify() {
  try {
    const { works, issues, meters, digests } = await runNotifications(new Date());
    console.log(`notifications: works ${works}, new issues ${issues}, meter reminders ${meters}, digests ${digests}`);
  } catch (e) {
    console.error(e);
  }
}

async function main() {
  if (!process.env.TELEGRAM_BOT_TOKEN) {
    console.log("TELEGRAM_BOT_TOKEN is empty: put the token from @BotFather into .env");
    process.exitCode = 1;
    return;
  }
  const me = await botApi<{ username: string }>("getMe", {});
  await botApi("deleteWebhook", {});
  console.log(`@${me.username} is listening; Ctrl+C to stop`);

  await notify();
  const timer = setInterval(notify, NOTIFY_MS);
  const getUpdates = (offset: number) =>
    botApi<{ update_id: number }[]>("getUpdates", { offset, timeout: POLL_S, allowed_updates: ["message"] }, (POLL_S + 10) * 1000);
  let offset = 0;
  while (running) {
    try {
      offset = await pollOnce(getUpdates, handleUpdate, offset);
    } catch (e) {
      console.error(e instanceof Error ? e.message : e);
      await sleep(RETRY_MS);
    }
  }
  clearInterval(timer);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
