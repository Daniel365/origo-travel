export class CosUploadConfigResponseDto {
  tmpSecretId: string;
  tmpSecretKey: string;
  sessionToken: string;
  bucket: string;
  region: string;
  key: string;
  publicUrl: string;
  startTime: number;
  expiredTime: number;
}
