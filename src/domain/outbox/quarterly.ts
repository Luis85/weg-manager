const quarterEnds = { 1: "03-31", 2: "06-30", 3: "09-30", 4: "12-31" } as const;
type Quarter = keyof typeof quarterEnds;

export const validQuarterlyPeriod = (year: number, quarter: number): quarter is Quarter =>
  Number.isInteger(year) &&
  year >= 1 &&
  year <= 9999 &&
  Number.isInteger(quarter) &&
  quarter >= 1 &&
  quarter <= 4;

export const quarterlyBounds = (year: number, quarter: Quarter, today: string) => {
  const yearLabel = String(year).padStart(4, "0");
  const firstMonth = String((quarter - 1) * 3 + 1).padStart(2, "0");
  const lastDay = `${yearLabel}-${quarterEnds[quarter]}`;
  return {
    period: `${yearLabel}-Q${quarter}`,
    start: `${yearLabel}-${firstMonth}-01`,
    end: lastDay < today ? lastDay : today,
  };
};

export const validQuarterlyContent = ({
  factIds,
  german,
  english,
}: {
  readonly factIds: readonly string[];
  readonly german: string;
  readonly english: string;
}) =>
  factIds.length > 0 &&
  new Set(factIds).size === factIds.length &&
  factIds.every((id) => id.trim() !== "") &&
  german.trim() !== "" &&
  english.trim() !== "";
