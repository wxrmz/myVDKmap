import assert from "node:assert/strict";
import { pollOnce } from "./telegramBot";

async function main() {
  const handled: number[] = [];
  const asked: number[] = [];
  const batch = [{ update_id: 7 }, { update_id: 8 }, { update_id: 9 }];
  const getUpdates = async (offset: number) => {
    asked.push(offset);
    return batch.filter((u) => u.update_id >= offset);
  };
  const handle = async (u: unknown) => {
    const id = (u as { update_id: number }).update_id;
    if (id === 8) throw new Error("bad message");
    handled.push(id);
  };

  const error = console.error;
  console.error = () => {};
  const next = await pollOnce(getUpdates, handle, 0);
  console.error = error;
  assert.equal(next, 10, "a failing update still moves the offset past it");
  assert.deepEqual(handled, [7, 9]);
  assert.equal(await pollOnce(getUpdates, handle, next), 10, "nothing new keeps the offset");
  assert.deepEqual(asked, [0, 10]);
  console.log("telegramBot: ok");
}

main();
