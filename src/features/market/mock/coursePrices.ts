// PROTOTYPE DATA, replace with backend later.
//
// Inkbits prices for advanced courses. The first (basic) course of each
// category in the bundled catalog is FREE; other available courses carry a
// mock price here. Coming-soon courses are never purchasable.
export const COURSE_PRICES: Record<string, number> = {
  'csharp-foundations': 450,
  'prompt-engineering': 300,
};

export function coursePrice(courseId: string): number | null {
  return COURSE_PRICES[courseId] ?? null;
}
