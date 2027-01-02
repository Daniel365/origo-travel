export class CosUploadConfigResponseDto {
  tmp_secret_id: string;
  tmp_secret_key: string;
  session_token: string;
  bucket: string;
  region: string;
  key: string;
  public_url: string;
  start_time: number;
  expired_time: number;
}
