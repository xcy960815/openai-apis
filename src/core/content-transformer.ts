import { marked } from 'marked';

import { ContentTransformer } from '../types/sdk-types';

type ContentTransformerOptions = {
  markdown2Html?: boolean;
  transformResponseContent?: ContentTransformer;
};

const identityTransformer: ContentTransformer = (text) => text;

/**
 * 创建响应内容转换器，优先级为：`transformResponseContent` > `markdown2Html` > 原样返回。
 *
 * @param options 转换配置项
 * @returns 响应文本转换函数
 */
export function createContentTransformer(options: ContentTransformerOptions): ContentTransformer {
  const { markdown2Html, transformResponseContent } = options;

  if (transformResponseContent) {
    return transformResponseContent;
  }

  if (markdown2Html) {
    return (text: string) => marked(text) as string;
  }

  return identityTransformer;
}
