import { Column, Entity } from 'typeorm';
import { BaseEntity } from './baseEntity';
import { DbNameEnum } from './dbName';

export interface MessageTemplateTranslation {
  title: string;
  content: string;
}

export type MessageTemplateTranslations = Record<string, MessageTemplateTranslation>;

/** 通知文案与微信模板配置，全部落库，代码不写死文案（默认模板仅作 seed 与兜底） */
@Entity({ name: DbNameEnum.notificationTemplate })
export class MessageTemplate extends BaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 64 })
  name: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  translations: MessageTemplateTranslations;

  @Column({ type: 'varchar', length: 128, nullable: true })
  wechat_template_id: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  wechat_page: string | null;

  /** { "thing1": "{actor}", "thing2": "{excerpt}", "time3": "{time}" } */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  wechat_data: Record<string, string>;

  @Column({ type: 'boolean', default: true })
  enabled: boolean = true;

  @Column({ type: 'boolean', default: true })
  wechat_enabled: boolean = true;
}
