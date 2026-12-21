import * as rules from "./rules";
import type { DocumentOutput } from "./schemas";

export { classifyIssue, parseBill } from "./rules";

export async function summarizeDocument(text: string): Promise<DocumentOutput> {
  return { ...rules.summarizeDocument(text), buildings: await rules.bindBuildings(text) };
}

export async function districtDigest(id: string) {
  const facts = await rules.districtFacts(id);
  return facts && rules.districtDigest(facts);
}
