import { Column, Entity } from 'typeorm';
import { BaseEntity } from './baseEntity';

export interface MessageTemplateTranslation {
  title: string;
  content: string;
}

export type MessageTemplateTranslations = Record<string, MessageTemplateTranslation>;

/** 通知文案与微信模板配置，全部落库，代码不写死文案（默认模板仅作 seed 与兜底） */
@Entity({ name: 'message_template' })
export class MessageTemplate extends BaseEntity {
  @Column({ type: 'varchar', length: 64, unique: true })
  code: string;

  @Column({ type: 'varchar', length: 64 })
  name: string;

  @Column({ type: 'jsonb', default: () => "'{}'" })
  translations: MessageTemplateTranslations;

  @Column({ name: 'wechat_template_id', type: 'varchar', length: 128, nullable: true })
  wechatTemplateId: string | null;

  @Column({ name: 'wechat_page', type: 'varchar', length: 255, nullable: true })
  wechatPage: string | null;

  /** { "thing1": "{actor}", "thing2": "{excerpt}", "time3": "{time}" } */
  @Column({ name: 'wechat_data', type: 'jsonb', default: () => "'{}'" })
  wechatData: Record<string, string>;

  @Column({ type: 'boolean', default: true })
  enabled: boolean = true;

  @Column({ name: 'wechat_enabled', type: 'boolean', default: true })
  wechatEnabled: boolean = true;
}
