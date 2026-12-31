export enum ItemType {
  transport = 'transport',
  sight = 'sight',
  food = 'food',
  lodging = 'lodging',
  ceremony = 'ceremony',
}

export enum TransitMode {
  none = 'none',
  walk = 'walk',
  grab = 'grab',
  taxi = 'taxi',
  metro = 'metro',
  train = 'train',
  bus = 'bus',
  car = 'car',
  ferry = 'ferry',
  flight = 'flight',
}

export enum Group {
  solo = 'solo',
  couple = 'couple',
  family = 'family',
}

export enum Pace {
  slow = 'slow',
  normal = 'normal',
  dense = 'dense',
}

export enum Level {
  low = 'low',
  mid = 'mid',
  high = 'high',
}

export enum RiskLevel {
  error = 'error',
  warn = 'warn',
  info = 'info',
}

export enum RiskCode {
  GEO_MIXED_REGIONS = 'GEO_MIXED_REGIONS',
  DAYS_CLAMPED = 'DAYS_CLAMPED',
  RAINY_SEASON = 'RAINY_SEASON',
  CLOSED_ON_WEEKDAY = 'CLOSED_ON_WEEKDAY',
  OVERTIME = 'OVERTIME',
}

export enum UserPlan {
  free = 'free',
  member = 'member',
}

export enum AccountStatus {
  active = 'active',
  disabled = 'disabled',
}

export enum GenerationStatus {
  success = 'success',
  failed = 'failed',
}

export enum OptimizeAction {
  slowDown = 'slowDown',
  saveMoney = 'saveMoney',
  comfort = 'comfort',
}

export enum ConsoleRole {
  admin = 'admin',
  operator = 'operator',
}
