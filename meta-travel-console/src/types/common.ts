export interface Envelope<T> {
  success: boolean;
  code?: string;
  data?: T;
  statusCode?: number;
}

export interface PageInfo {
  total: number;
  page: number;
  pageSize: number;
}

export interface Paged<T> {
  list: T[];
  pageInfo: PageInfo;
}

export interface ListQuery {
  page: number;
  pageSize: number;
  keyword?: string;
  status?: string;
}

export interface ValidationIssue {
  field: string;
  rule: string;
}
