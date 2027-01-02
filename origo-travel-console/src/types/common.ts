export interface Envelope<T> {
  success: boolean;
  code?: string;
  data?: T;
  statusCode?: number;
}

export interface PageInfo {
  total: number;
  page: number;
  page_size: number;
}

export interface Paged<T> {
  list: T[];
  page_info: PageInfo;
}

export interface ListQuery {
  page: number;
  page_size: number;
  keyword?: string;
  status?: string;
  [key: string]: string | number | undefined;
}

export interface ValidationIssue {
  field: string;
  rule: string;
}
