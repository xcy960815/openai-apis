import { FetchOpenAITransport } from '../../transports/fetch-openai-transport';

describe('FetchOpenAITransport', () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it('decodes multi-byte UTF-8 characters split across SSE chunks', async () => {
    const encoder = new TextEncoder();
    const payload = JSON.stringify({
      id: 'chatcmpl-utf8',
      choices: [
        {
          index: 0,
          delta: {
            content: '北京🌤️',
            tool_calls: [{ index: 0, function: { arguments: '{"city":"北京"}' } }],
          },
        },
      ],
    });
    const bytes = encoder.encode(`data: ${payload}\n\ndata: [DONE]\n\n`);
    const splitPoint = bytes.indexOf(0xe5) + 1;

    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: true,
      body: (async function* () {
        yield bytes.slice(0, splitPoint);
        yield bytes.slice(splitPoint);
      })(),
      text: async () => '',
    }) as unknown as typeof fetch;

    const messages: Array<string> = [];
    const transport = new FetchOpenAITransport({ apiKey: 'test-key' });

    await transport.request(
      '/chat/completions',
      {
        method: 'POST',
        body: '{}',
        onMessage: (data) => {
          messages.push(data);
        },
      },
      new AbortController().signal,
    );

    expect(messages).toEqual([payload, '[DONE]']);
    expect(JSON.parse(messages[0]).choices[0].delta.content).toBe('北京🌤️');
    expect(JSON.parse(messages[0]).choices[0].delta.tool_calls[0].function.arguments).toBe(
      '{"city":"北京"}',
    );
  });
});
