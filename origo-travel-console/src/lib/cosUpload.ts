import COS from "cos-js-sdk-v5";
import { Apis } from "@/api";

/** 参照 shen-quan：前端取 STS 临时密钥后直传 COS，返回公开访问地址。 */
export async function uploadImageToCos({ file }: { file: File }): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("仅支持图片文件");
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error("图片大小不能超过 10MB");
  }
  const config = await Apis.upload.cosConfig({ params: { file_name: file.name } });
  const cos = new COS({
    ExpiredTime: config.expired_time,
    SecretId: config.tmp_secret_id,
    SecretKey: config.tmp_secret_key,
    SecurityToken: config.session_token,
    StartTime: config.start_time,
  });
  await new Promise<void>((resolve, reject) => {
    cos.putObject(
      {
        Body: file,
        Bucket: config.bucket,
        Key: config.key,
        Region: config.region,
      },
      (err: unknown) => {
        if (err) {
          reject(err instanceof Error ? err : new Error("图片上传失败"));
          return;
        }
        resolve();
      },
    );
  });
  return config.public_url;
}
