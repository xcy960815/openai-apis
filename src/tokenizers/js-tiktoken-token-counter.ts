import { Tiktoken } from 'js-tiktoken/lite';
import cl100kBase from 'js-tiktoken/ranks/cl100k_base';
import o200kBase from 'js-tiktoken/ranks/o200k_base';

import { TokenCountOptions, TokenCounter } from '../types/sdk-types';

const O200K_MODEL_PATTERNS = [/^gpt-5/i, /^gpt-4o/i, /^gpt-4\.1/i, /^o[1-9]/i];

/**
 * 基于 `js-tiktoken/lite` 的默认 Token 计数器，按模型名称自动在 `o200k_base` 与 `cl100k_base` 间切换。
 */
export class JsTiktokenTokenCounter implements TokenCounter {
  private readonly cl100kTokenizer = new Tiktoken(cl100kBase);
  private readonly o200kTokenizer = new Tiktoken(o200kBase);

  /**
   * 计算给定文本在目标模型下的 Token 数量。
   *
   * @param text 待估算文本
   * @param options 含可选模型名的计数选项
   * @returns 估算的 Token 数量
   */
  public async count(text: string, options?: TokenCountOptions): Promise<number> {
    return this.getTokenizer(options?.model).encode(text).length;
  }

  /**
   * 按模型名称选择分词器：未指定模型或匹配 `gpt-5` / `gpt-4o` / `gpt-4.1` / `o1–o9` 时使用 `o200k_base`，
   * 其余模型回退至 `cl100k_base`。
   *
   * @param model 模型名称
   * @returns 对应的 `Tiktoken` 实例
   */
  private getTokenizer(model?: string): Tiktoken {
    const normalizedModel = model?.trim().toLowerCase();

    if (!normalizedModel) {
      return this.o200kTokenizer;
    }

    if (O200K_MODEL_PATTERNS.some((pattern) => pattern.test(normalizedModel))) {
      return this.o200kTokenizer;
    }

    return this.cl100kTokenizer;
  }
}

/**
 * @deprecated Use `JsTiktokenTokenCounter` instead.
 */
export class Gpt3TokenizerTokenCounter extends JsTiktokenTokenCounter {}
