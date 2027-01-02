import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';
import * as STS from 'qcloud-cos-sts';

export interface CosUploadConfig {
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

const ALLOWED_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'avif']);

/** 参照 shen-quan TencentCosProvider：管理端前端持 STS 临时密钥直传 COS，服务端不下发长期密钥。 */
@Injectable()
export class CosUploadService {
  generateConfig({
    fileName = 'cover.jpg',
    folder = 'covers',
  }: {
    fileName?: string;
    folder?: string;
  }): Promise<CosUploadConfig> {
    const secretId = process.env.COS_SECRET_ID?.trim() || '';
    const secretKey = process.env.COS_SECRET_KEY?.trim() || '';
    const bucket = process.env.COS_BUCKET?.trim() || '';
    const region = process.env.COS_REGION?.trim() || '';
    const appId = process.env.COS_APP_ID?.trim() || '';
    const missing = [
      ['COS_SECRET_ID', secretId],
      ['COS_SECRET_KEY', secretKey],
      ['COS_BUCKET', bucket],
      ['COS_REGION', region],
      ['COS_APP_ID', appId],
    ]
      .filter(([, value]) => !value)
      .map(([key]) => key);
    if (missing.length > 0) {
      throw new Error(`COS 未配置（缺少 ${missing.join('、')}），封面暂不可上传`);
    }

    const extension = (fileName.split('.').pop() || 'jpg').toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(extension) ? extension : 'jpg';
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    const key = `console/${folder}/${stamp}/${stamp}_${crypto.randomBytes(6).toString('hex')}.${safeExt}`;
    const expiresIn = 1800;
    const startTime = Math.floor(Date.now() / 1000);
    const expiredTime = startTime + expiresIn;

    const policy = {
      version: '2.0',
      statement: [
        {
          action: ['name/cos:PutObject'],
          effect: 'allow',
          resource: [`qcs::cos:${region}:uid/${appId}:${bucket}/${key}`],
        },
      ],
    };

    return new Promise((resolve, reject) => {
      STS.getCredential(
        { secretId, secretKey, policy, durationSeconds: expiresIn },
        (err: Error | null, credential: any) => {
          if (err || !credential?.credentials) {
            reject(err || new Error('获取 COS 临时密钥失败'));
            return;
          }
          resolve({
            tmp_secret_id: credential.credentials.tmpSecretId,
            tmp_secret_key: credential.credentials.tmpSecretKey,
            session_token: credential.credentials.sessionToken,
            bucket,
            region,
            key,
            public_url: `https://${bucket}.cos.${region}.myqcloud.com/${key}`,
            start_time: startTime,
            expired_time: expiredTime,
          });
        },
      );
    });
  }
}
