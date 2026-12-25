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

export class FetchOpenAITransport implements OpenAITransport {
  private readonly apiKey: string;
  private readonly apiBaseUrl: string;
  private readonly organization?: string;

  constructor(options: OpenAITransportOptions) {
    const { apiKey, apiBaseUrl, baseURL, organization } = options;

    this.apiKey = apiKey;
    this.apiBaseUrl = (apiBaseUrl ?? baseURL ?? 'https://api.openai.com').replace(/\/+$/, '');
    this.organization = organization;
  }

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

    for await (const chunk of this.streamAsyncIterable(body)) {
      const chunkString = new TextDecoder().decode(chunk);
      parser.feed(chunkString);
    }
  }

  private buildApiUrl(path: string): string {
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    return this.apiBaseUrl.endsWith('/v1')
      ? `${this.apiBaseUrl}${normalizedPath}`
      : `${this.apiBaseUrl}/v1${normalizedPath}`;
  }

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
