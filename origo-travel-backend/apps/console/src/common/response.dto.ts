export class PageInfoResponseDto {
  total: number;
  page: number;
  page_size: number;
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
