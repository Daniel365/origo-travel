export class PageInfoResponseDto {
  total: number;
  page: number;
  pageSize: number;
}

export class IdDeletedResponseDto {
  id: string;
}

export class CodeDeletedResponseDto {
  code: string;
}

export class SuccessResponseDto {
  success: boolean;
}
