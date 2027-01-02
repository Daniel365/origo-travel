export const APP_USER_ROLE_CODE = 'USER';
export const APP_GUEST_ROLE_CODE_CONST = 'GUEST';

export interface AppPermissionOption {
  code: string;
  label: string;
  group: string;
}

export const APP_PERMISSION_OPTIONS: AppPermissionOption[] = [
  { code: 'content:read', label: '浏览公开内容（推荐路线/目的地/景点）', group: '内容与浏览' },
  { code: 'trip:generate', label: '行程 AI 生成（访客走试用配额，用户走套餐配额）', group: '行程生成' },
  { code: 'trip:read-own', label: '查看自己的行程', group: '行程管理' },
  { code: 'trip:manage', label: '管理行程（优化/清单勾选等高级操作）', group: '行程管理' },
  { code: 'circle:write', label: '圈子发帖', group: '圈子互动' },
  { code: 'circle:comment', label: '圈子评论', group: '圈子互动' },
  { code: 'circle:interact', label: '点赞与收藏', group: '圈子互动' },
  { code: 'circle:upload', label: '发帖上传图片', group: '圈子互动' },
  { code: 'member:purchase', label: '购买与续费会员套餐', group: '会员权益' },
];

export const BUILT_IN_GUEST_PERMISSIONS = [
  'content:read',
  'trip:generate',
  'trip:read-own',
];

export const BUILT_IN_USER_PERMISSIONS = [
  'content:read',
  'trip:generate',
  'trip:read-own',
  'trip:manage',
  'circle:write',
  'circle:comment',
  'circle:interact',
  'circle:upload',
  'member:purchase',
];
