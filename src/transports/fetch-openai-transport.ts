import 'isomorphic-fetch';

import { createParser } from 'eventsource-parser';

import {
  AnswerResponse,
  ChatgptErrorOption,
  FetchRequestInit,
  OpenAITransport,
  OpenAITransportOptions,
} from '../types/sdk-types';
import { ChatgptError } from '../errors/chatgpt-error';

/**
 * 基于标准 `fetch` 与 `eventsource-parser` 的默认 OpenAI-compatible 传输层实现，
 * 兼顾 Node.js 与浏览器环境。
 */
export class FetchOpenAITransport implements OpenAITransport {
  private readonly apiKey: string;
  private readonly apiBaseUrl: string;
  private readonly organization?: string;

  /**
   * 创建 `FetchOpenAITransport` 实例。
   *
   * @param options 鉴权密钥、服务地址与可选组织配置
   */
  constructor(options: OpenAITransportOptions) {
    const { apiKey, apiBaseUrl, baseURL, organization } = options;

    this.apiKey = apiKey;
    this.apiBaseUrl = (apiBaseUrl ?? baseURL ?? 'https://api.openai.com').replace(/\/+$/, '');
    this.organization = organization;
  }

  /**
   * 发起 HTTP 请求；非 2xx 响应会封装为 `ChatgptError` 抛出。
   * 传入 `onMessage` 时按 SSE 事件流消费，并使用带 `{ stream: true }` 的有状态 `TextDecoder`
   * 正确解码跨网络分片的多字节 UTF-8 字符。
   *
   * @param path 相对于 `/v1` 的接口路径
   * @param requestInit `fetch` 请求参数与可选 SSE 回调
   * @param abortSignal 用于中止请求的 `AbortSignal`
   * @returns 非流式模式下返回响应对象；流式模式下消费完成后返回 `void`
   */
  public async request<R extends object>(
    path: string,
    requestInit: FetchRequestInit,
    abortSignal: AbortSignal,
  ): Promise<AnswerResponse<R> | void> {
    const { onMessage, headers, ...fetchOptions } = requestInit;
    const response = (await fetch(this.buildApiUrl(path), {
      signal: abortSignal,
      ...fetchOptions,
      headers: this.buildHeaders(headers),
    })) as AnswerResponse<R>;

    if (!response.ok) {
      const errorOption: ChatgptErrorOption = {
        url: response.url,
        status: response.status,
        statusText: response.statusText,
      };
      let errorMsg = response.statusText;
      const data = await response.text().catch(() => '');

      if (data) {
        try {
          const json = JSON.parse(data) as { error?: { message?: string } };
          errorMsg = json?.error?.message || data;
        } catch {
          errorMsg = data;
        }
      }

      throw new ChatgptError(errorMsg, errorOption);
    }

    if (!onMessage) {
      return response;
    }

    const parser = createParser((event) => {
      if (event.type === 'event') {
        onMessage(event.data);
      }
    });
    const body = response.body;

    if (!body) {
      return;
    }

    const decoder = new TextDecoder();

    for await (const chunk of this.streamAsyncIterable(body)) {
      const chunkString = decoder.decode(chunk, { stream: true });
      if (chunkString) {
        parser.feed(chunkString);
      }
    }

    const trailing = decoder.decode();
    if (trailing) {
      parser.feed(trailing);
    }
  }

  /**
   * 拼接完整请求 URL，兼容 `apiBaseUrl` 带或不带 `/v1` 后缀的两种写法。
   *
   * @param path 接口相对路径
   * @returns 归一化后的完整请求 URL
   */
  private buildApiUrl(path: string): string {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return this.apiBaseUrl.endsWith('/v1')
      ? `${this.apiBaseUrl}${normalizedPath}`
      : `${this.apiBaseUrl}/v1${normalizedPath}`;
  }

  /**
   * 构建默认鉴权与 JSON 请求头，并合并调用方附加头信息。
   *
   * @param extraHeaders 额外请求头（同名键会覆盖默认值）
   * @returns 合并后的 `Headers` 实例
   */
  private buildHeaders(extraHeaders?: HeadersInit): Headers {
    const headers = new Headers({
      Authorization: `Bearer ${this.apiKey}`,
      'Content-Type': 'application/json',
    });

    if (this.organization) {
      headers.set('OpenAI-Organization', this.organization);
    }

    if (extraHeaders) {
      new Headers(extraHeaders).forEach((value, key) => {
        headers.set(key, value);
      });
    }

    return headers;
  }

  /**
   * 将浏览器 `ReadableStream` 或 Node.js `AsyncIterable` 统一适配为字节块异步迭代。
   *
   * @param stream HTTP 响应体流
   * @returns 逐块产出的 `Uint8Array` 异步可迭代对象
   */
  private async *streamAsyncIterable(
    stream: ReadableStream<Uint8Array> | AsyncIterable<Uint8Array>,
  ): AsyncIterable<Uint8Array> {
    if ('getReader' in stream) {
      const reader = stream.getReader();

      try {
        while (true) {
          const { done, value } = await reader.read();

          if (done) {
            return;
          }

          yield value!;
        }
      } finally {
        reader.releaseLock();
      }
    } else {
      for await (const chunk of stream) {
        yield chunk;
      }
    }
  }
}
