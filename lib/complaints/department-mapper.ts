import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

const CATEGORY_TO_DEPT_TARGETS: Record<string, { code: string; keywords: string[] }> = {
  plumbing: { code: "PLB", keywords: ["plumb", "water", "pipe"] },
  electrical: { code: "ELC", keywords: ["electr", "power", "light"] },
  hvac: { code: "HVC", keywords: ["hvac", "ac", "air", "cool", "vent"] },
  carpentry: { code: "CRP", keywords: ["carpent", "wood", "furniture", "door"] },
  it_network: { code: "ITN", keywords: ["it", "network", "wifi", "internet"] },
  housekeeping: { code: "HSK", keywords: ["housekeep", "clean", "sanit", "janitor"] },
  security: { code: "SEC", keywords: ["secur", "cctv", "access", "guard"] },
  general: { code: "GEN", keywords: ["general", "maintenance", "other"] },
};

export async function resolveDepartmentForCategory(
  supabase: SupabaseClient<Database>,
  organizationId: string,
  category: string
): Promise<string | null> {
  const { data: departments, error } = await supabase
    .from("departments")
    .select("id, name, code")
    .eq("organization_id", organizationId)
    .eq("is_active", true);

  if (error || !departments || departments.length === 0) {
    return null;
  }

  const target = CATEGORY_TO_DEPT_TARGETS[category] ?? CATEGORY_TO_DEPT_TARGETS.general;

  const byCode = departments.find(
    (dept) => dept.code?.trim().toUpperCase() === target.code
  );
  if (byCode) {
    return byCode.id;
  }

  const byKeyword = departments.find((dept) => {
    const normalized = dept.name.toLowerCase();
    return target.keywords.some((kw) => normalized.includes(kw));
  });
  if (byKeyword) {
    return byKeyword.id;
  }

  const generalFallback = departments.find(
    (dept) =>
      dept.code?.trim().toUpperCase() === "GEN" ||
      dept.name.toLowerCase().includes("general")
  );
  return generalFallback?.id ?? null;
}
