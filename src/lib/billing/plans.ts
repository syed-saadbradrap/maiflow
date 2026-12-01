export type PlanFeatureKey =
  | "automations"
  | "segments"
  | "signup_forms"
  | "landing_pages"
  | "api_access"
  | "webhooks"
  | "integrations"
  | "priority_support"
  | "custom_domains"
  | "advanced_analytics";

export type PlanDefinition = {
  key: string;
  name: string;
  description: string;
  monthlyPriceCents: number;
  yearlyPriceCents: number;
  contactLimit: number;
  emailLimit: number;
  teamMemberLimit: number;
  automationLimit: number;
  campaignLimit: number;
  features: PlanFeatureKey[];
  sortOrder: number;
  trialDays?: number;
};

export const DEFAULT_PLAN_DEFINITIONS: PlanDefinition[] = [
  {
    key: "free",
    name: "Free",
    description: "Get started with core email marketing.",
    monthlyPriceCents: 0,
    yearlyPriceCents: 0,
    contactLimit: 500,
    emailLimit: 2_000,
    teamMemberLimit: 1,
    automationLimit: 1,
    campaignLimit: 5,
    features: ["automations", "segments", "signup_forms"],
    sortOrder: 10,
  },
  {
    key: "starter",
    name: "Starter",
    description: "For growing lists and regular campaigns.",
    monthlyPriceCents: 2_900,
    yearlyPriceCents: 29_000,
    contactLimit: 5_000,
    emailLimit: 20_000,
    teamMemberLimit: 3,
    automationLimit: 5,
    campaignLimit: 25,
    features: [
      "automations",
      "segments",
      "signup_forms",
      "landing_pages",
      "api_access",
    ],
    sortOrder: 20,
    trialDays: 14,
  },
  {
    key: "growth",
    name: "Growth",
    description: "Automation and API access for scaling teams.",
    monthlyPriceCents: 7_900,
    yearlyPriceCents: 79_000,
    contactLimit: 25_000,
    emailLimit: 100_000,
    teamMemberLimit: 10,
    automationLimit: 25,
    campaignLimit: 100,
    features: [
      "automations",
      "segments",
      "signup_forms",
      "landing_pages",
      "api_access",
      "webhooks",
      "integrations",
      "advanced_analytics",
    ],
    sortOrder: 30,
    trialDays: 14,
  },
  {
    key: "pro",
    name: "Pro",
    description: "Higher limits and priority support.",
    monthlyPriceCents: 19_900,
    yearlyPriceCents: 199_000,
    contactLimit: 100_000,
    emailLimit: 500_000,
    teamMemberLimit: 25,
    automationLimit: 100,
    campaignLimit: 500,
    features: [
      "automations",
      "segments",
      "signup_forms",
      "landing_pages",
      "api_access",
      "webhooks",
      "integrations",
      "advanced_analytics",
      "priority_support",
      "custom_domains",
    ],
    sortOrder: 40,
    trialDays: 14,
  },
  {
    key: "business",
    name: "Business",
    description: "Enterprise-ready volume and collaboration.",
    monthlyPriceCents: 49_900,
    yearlyPriceCents: 499_000,
    contactLimit: 500_000,
    emailLimit: 2_000_000,
    teamMemberLimit: 100,
    automationLimit: 500,
    campaignLimit: 2_000,
    features: [
      "automations",
      "segments",
      "signup_forms",
      "landing_pages",
      "api_access",
      "webhooks",
      "integrations",
      "advanced_analytics",
      "priority_support",
      "custom_domains",
    ],
    sortOrder: 50,
    trialDays: 30,
  },
];

export function planLimitsFromDefinition(plan: PlanDefinition) {
  return {
    contactLimit: plan.contactLimit,
    emailLimit: plan.emailLimit,
    teamMemberLimit: plan.teamMemberLimit,
    automationLimit: plan.automationLimit,
    campaignLimit: plan.campaignLimit,
  };
}
