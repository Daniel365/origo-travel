import { alovaInstance } from './core/instance'
import { createApis, mountApis, withConfigType } from './createApis'

/** 全局接口配置（由 alova gen 生成的 globals.d.ts 引用） */
export const $$userConfigMap = withConfigType({})

const Apis = createApis(alovaInstance, $$userConfigMap)

mountApis(Apis)

export default Apis
export { alovaInstance, Apis }
export { ApiError, errorText } from './core/handlers'
