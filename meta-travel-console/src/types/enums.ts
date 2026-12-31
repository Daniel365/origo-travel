export const userPlans = ["free", "member"] as const;
export type UserPlan = (typeof userPlans)[number];

export const accountStatuses = ["active", "disabled"] as const;
export type AccountStatus = (typeof accountStatuses)[number];

export const generationStatuses = ["success", "failed"] as const;
export type GenerationStatus = (typeof generationStatuses)[number];

export const consoleRoles = ["admin", "operator"] as const;
export type ConsoleRole = (typeof consoleRoles)[number];

export const enumValues = {
  userPlan: userPlans,
  accountStatus: accountStatuses,
  generationStatus: generationStatuses,
  consoleRole: consoleRoles,
} as const;

export type EnumName = keyof typeof enumValues;
