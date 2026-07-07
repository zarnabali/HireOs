type ResumeItem = Record<string, unknown>;

function firstString(item: ResumeItem | undefined, keys: string[]): string | undefined {
  if (!item) return undefined;
  for (const key of keys) {
    const value = item[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return undefined;
}

export function experienceTitle(item: ResumeItem | undefined) {
  return firstString(item, ["title", "role", "position", "job_title", "jobTitle", "designation"]) ?? "Experience";
}

export function experienceCompany(item: ResumeItem | undefined) {
  return firstString(item, ["company", "company_name", "companyName", "employer", "organization", "organisation"]) ?? "Company not extracted";
}

export function experienceDateRange(item: ResumeItem | undefined) {
  const start = firstString(item, ["start_date", "startDate", "from", "start"]);
  const end = firstString(item, ["end_date", "endDate", "to", "end", "duration"]);
  return [start, end].filter(Boolean).join(" - ");
}

export function experienceAchievements(item: ResumeItem | undefined) {
  if (!item) return [];
  const achievements = item.achievements ?? item.responsibilities ?? item.highlights ?? item.bullets;
  if (Array.isArray(achievements)) {
    return achievements.filter((value): value is string => typeof value === "string" && Boolean(value.trim()));
  }
  const description = item.description ?? item.summary;
  return typeof description === "string" && description.trim() ? [description] : [];
}
