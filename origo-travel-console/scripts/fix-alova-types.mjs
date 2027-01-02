// alova gen 默认生成 Method<...> 返回类型；本项目 Apis.* 在运行时走 Promise 用法（await / .then），
// 且 alova 响应拦截器已解包 data，因此把 Alova2Method 返回类型统一改写为 Promise<ResolvedData>。
import fs from "node:fs";
import path from "node:path";

const file = path.resolve(process.cwd(), "src/api/globals.d.ts");
let s = fs.readFileSync(file, "utf8");
const oldBlock = `    ? Method<
        AlovaGenerics<
          CurrentConfig extends undefined
            ? ExtractUserDefinedTransformed<DefinitionKey, Responded>
            : CurrentConfig['transform'] extends (...args: any[]) => any
              ? Awaited<ReturnType<CurrentConfig['transform']>>
              : ExtractUserDefinedTransformed<DefinitionKey, Responded>,
          any,
          RequestConfig,
          Response,
          ResponseHeader,
          L1Cache,
          L2Cache,
          SE
        >
      >`;
const newBlock = `    ? Promise<
        CurrentConfig extends undefined
          ? ExtractUserDefinedTransformed<DefinitionKey, Responded>
          : CurrentConfig['transform'] extends (...args: any[]) => any
            ? Awaited<ReturnType<CurrentConfig['transform']>>
            : ExtractUserDefinedTransformed<DefinitionKey, Responded>
      >`;
if (s.includes(oldBlock)) {
  s = s.replace(oldBlock, newBlock);
  fs.writeFileSync(file, s);
  console.log("[fix-alova-types] Alova2Method return type -> Promise");
} else {
  console.log("[fix-alova-types] already patched or pattern changed");
}
