import { HOME_PREFIX, type HomeItemInput } from "./homeCommands";

/**
 * GRAYSON-SEASON-PACKS-001 (campaign item C3.5): spring and fall house jobs, offered as a list he ticks.
 * Each ticked job saves as an ordinary yearly "Home: …" reminder through the same command as one job
 * typed by hand. Pure: the lists, the next date for a season, and what to save.
 */
export type Season = "SPRING" | "FALL";
export const SEASONS: readonly Season[] = ["SPRING", "FALL"];
export interface SeasonJob { item: string; details: string }

export const SEASON_JOBS: Record<Season, readonly SeasonJob[]> = {
  SPRING: [
    { item: "Gutters, spring", details: "Clear the winter debris; check the downspouts drain away from the house." },
    { item: "Outside taps on", details: "Turn the outside taps back on and check for a leak or a split pipe." },
    { item: "AC check", details: "Clear around the outdoor unit, change the filter, run it before the heat." },
    { item: "Winter car kit out", details: "Take out what you won't need; keep the booster cables." },
    { item: "Winter tires off", details: "Once nights stay above freezing." },
    { item: "Mower tune-up", details: "Oil, blade and fresh fuel." },
    { item: "Roof and siding look", details: "Walk round the house for winter damage." },
  ],
  FALL: [
    { item: "Gutters, fall", details: "Clear the leaves once the trees are bare; check the downspouts." },
    { item: "Outside taps off", details: "Drain and store the hoses; shut the outside taps before the first freeze." },
    { item: "Furnace start-up", details: "Run it before the cold, change the filter, test the CO detectors." },
    { item: "Winter car kit", details: "Scraper, blanket, booster cables, sand, a phone charger." },
    { item: "Winter tires on", details: "Book it before the first snow." },
    { item: "Mower put away", details: "Run it dry or add stabilizer; clean the deck." },
    { item: "Drafts and weatherstripping", details: "Check doors and windows for drafts." },
  ],
};

/** Month and day each season's jobs fall due, local. */
const SEASON_START: Record<Season, { month: number; day: number }> = { SPRING: { month: 4, day: 1 }, FALL: { month: 10, day: 1 } };
const pad = (n: number) => String(n).padStart(2, "0");

/** The season's next start on or after today (YYYY-MM-DD): this year's, or next year's once it has passed. */
export function nextSeasonDate(season: Season, today: string): string {
  const { month, day } = SEASON_START[season];
  const year = Number(today.slice(0, 4));
  const thisYear = `${year}-${pad(month)}-${pad(day)}`;
  return thisYear >= today ? thisYear : `${year + 1}-${pad(month)}-${pad(day)}`;
}

/** The season whose next start comes soonest, so the list opens on the one coming up. */
export function comingSeason(today: string): Season {
  return nextSeasonDate("SPRING", today) <= nextSeasonDate("FALL", today) ? "SPRING" : "FALL";
}

/** True when this job is already an open "Home: …" job, so ticking it again would make a second one. */
export const alreadyListed = (job: SeasonJob, openTitles: ReadonlySet<string>) => openTitles.has(`${HOME_PREFIX}${job.item}`);

/**
 * What to save for the ticked jobs: once a year from the chosen date, the details as the reminder's words only
 * (generic advice is not something he told BEYOND about his house, so no HOME fact). Jobs already listed are skipped.
 */
export function seasonInputs(season: Season, ticked: ReadonlySet<string>, firstDue: string, openTitles: ReadonlySet<string>): HomeItemInput[] {
  return SEASON_JOBS[season]
    .filter((job) => ticked.has(job.item) && !alreadyListed(job, openTitles))
    .map((job) => ({ item: job.item, details: job.details, keepFact: false, repeat: { every: 1, unit: "YEARS", firstDue } }));
}
