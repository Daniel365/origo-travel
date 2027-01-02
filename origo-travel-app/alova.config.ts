import type { Config } from '@alova/wormhole'

// For more config detailed visit:
// https://alova.js.org/tutorial/getting-started/extension-integration

export default <Config>{
  /**
   * extension only
   * whether to automatically update the interface, enabled by default, check every 5 minutes, closed when set to `false`
   */
  autoUpdate: {
    // Check for updates every 5 minutes
    interval: 5 * 60 * 1000,
    // Update when editor is launched
    launchEditor: true,
  },
  generator: [
    {
      /**
       * the bodyMediaType of the generated request body data. default is `application/json`
       */
      bodyMediaType: 'application/json',

      /**
       * exported global api name, you can access the generated api globally through this name, default is `Apis`.
       * it is required when multiple generators are configured, and it cannot be repeated
       */
      global: 'Apis',

      /**
       * filter or convert the generated api information, return an apiDescriptor, if this function is not specified, the apiDescripor object is not converted
       */
      handleApi: (apiDescriptor: { url: string, deprecated?: boolean, operationId?: string }) => {
        // baseURL 已带 /api/v1，去掉文档 URL 里的重复前缀
        if (apiDescriptor.url?.includes('/api/v1')) {
          apiDescriptor.url = apiDescriptor.url.replace('/api/v1', '')
        }

        // 过滤旧路径兼容端点
        if (apiDescriptor.deprecated) {
          return undefined
        }

        // 修复保留字 operationId "delete" 被 wormhole 追加 _N 后缀的问题
        if (apiDescriptor.operationId?.startsWith('delete')) {
          apiDescriptor.operationId = apiDescriptor.operationId.replace(/_(\d+)?$/, '')
        }

        return apiDescriptor
      },
      /**
       * file input. support:
       * 1. openapi json file url
       * 2. local file
       */
      input: 'http://127.0.0.1:3001/api-docs-json',

      /**
       * output path of interface file and type file.
       * Multiple generators cannot have the same address, otherwise the generated code will overwrite each other.
       */
      output: './src/api',

      /**
       * input file platform. Currently only swagger is supported.
       * When this parameter is specified, the input field only needs to specify the document address without specifying the openapi file
       */
      platform: 'swagger',

      /**
       * the mediaType of the generated response data. default is `application/json`
       */
      responseMediaType: 'application/json',

      /**
       * type of generated code. The options   are `auto/ts/typescript/module/commonjs`.
       */
      type: 'typescript',

      /**
       * the generated api version. options are `2` or `3`, default is `auto`.
       */
      version: 3,
    },
  ],
}
