import Anthropic from "@anthropic-ai/sdk";
import { readLabelAnswer, type LabelReading } from "../domain/labelAnswer";
import { ALFRED_MODELS, cost } from "./alfred/alfredClient";
import { addSpend, assertWithinCap } from "./alfred/alfredSpend";
import { markLabelSent } from "./labelScanState";

/**
 * GRAYSON-LABEL-SCAN-001 L3a (defaults 3, 7 and 8): read a nutrition label from one photo. The photo goes once to
 * Anthropic with his own Delta key and the everyday model, which answers through one tool so the answer is
 * structured; `readLabelAnswer` checks it. The cost counts on the monthly spend line and the call stops at his cap.
 *
 * The photo is never kept: it is only an argument here, sent and dropped. Nothing is written to the database, the
 * backup or anywhere else, and nothing is saved until he taps LOG on the form the reading fills. Loaded on demand, like
 * Delta's client, so the Anthropic SDK stays out of the first load.
 */
const ASK = `Read the nutrition facts label in this photo and call record_label once. Give the values for ONE serving exactly as printed. Put a field in "unreadable" (and leave it out) when you can't read it clearly; never estimate or guess a number, and never use 0 for a number you can't see. Calories are kcal; protein, carbs (total carbohydrate), fat (total fat) and fiber are grams; sodium is milligrams. If the photo isn't a nutrition label, put every field in "unreadable".`;

const FIELD = { type: ["number", "string"] } as const;
export const RECORD_LABEL_TOOL = {
  name: "record_label",
  description: "Record the numbers printed on one nutrition facts label, per serving.",
  input_schema: {
    type: "object" as const,
    properties: {
      name: { type: "string", description: "The product's name if the photo shows it." },
      servingText: { type: "string", description: "The serving size as printed, e.g. \"2/3 cup (55 g)\"." },
      servingGrams: { ...FIELD, description: "The serving's weight in grams (or volume in ml) as printed." },
      calories: FIELD, proteinG: FIELD, carbsG: FIELD, fatG: FIELD, fiberG: FIELD, sodiumMg: FIELD,
      unreadable: { type: "array", items: { type: "string", enum: ["calories", "proteinG", "carbsG", "fatG", "fiberG", "sodiumMg"] } },
    },
    required: ["unreadable"],
  },
};

export interface LabelPhoto { base64: string; mediaType: "image/jpeg" | "image/png" | "image/webp" }

/**
 * Sends the photo once and returns the checked reading and what it cost. Throws SPEND_CAP_REACHED at the cap (before
 * sending) and the client's own errors on a failed call; `describeAlfredError` words both.
 */
export async function readNutritionLabel(apiKey: string, photo: LabelPhoto, client: Pick<Anthropic, "messages"> = new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 0 })): Promise<{ reading: LabelReading; costUsd: number }> {
  assertWithinCap();
  markLabelSent();
  const response = await client.messages.create({
    model: ALFRED_MODELS.everyday,
    max_tokens: 600,
    tools: [RECORD_LABEL_TOOL],
    tool_choice: { type: "tool", name: RECORD_LABEL_TOOL.name },
    messages: [{ role: "user", content: [
      { type: "image", source: { type: "base64", media_type: photo.mediaType, data: photo.base64 } },
      { type: "text", text: ASK },
    ] }],
  });
  const costUsd = cost(response.usage as Anthropic.Beta.BetaUsage, "everyday");
  addSpend(costUsd);
  const answer = response.content.find((block) => block.type === "tool_use");
  return { reading: readLabelAnswer(answer?.type === "tool_use" ? answer.input : null), costUsd };
}
