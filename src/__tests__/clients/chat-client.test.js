var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __await = (this && this.__await) || function (v) { return this instanceof __await ? (this.v = v, this) : new __await(v); }
var __asyncGenerator = (this && this.__asyncGenerator) || function (thisArg, _arguments, generator) {
    if (!Symbol.asyncIterator) throw new TypeError("Symbol.asyncIterator is not defined.");
    var g = generator.apply(thisArg, _arguments || []), i, q = [];
    return i = Object.create((typeof AsyncIterator === "function" ? AsyncIterator : Object).prototype), verb("next"), verb("throw"), verb("return", awaitReturn), i[Symbol.asyncIterator] = function () { return this; }, i;
    function awaitReturn(f) { return function (v) { return Promise.resolve(v).then(f, reject); }; }
    function verb(n, f) { if (g[n]) { i[n] = function (v) { return new Promise(function (a, b) { q.push([n, v, a, b]) > 1 || resume(n, v); }); }; if (f) i[n] = f(i[n]); } }
    function resume(n, v) { try { step(g[n](v)); } catch (e) { settle(q[0][3], e); } }
    function step(r) { r.value instanceof __await ? Promise.resolve(r.value.v).then(fulfill, reject) : settle(q[0][2], r); }
    function fulfill(value) { resume("next", value); }
    function reject(value) { resume("throw", value); }
    function settle(f, v) { if (f(v), q.shift(), q.length) resume(q[0][0], q[0][1]); }
};
import { ChatClient } from '../../clients';
import { InMemoryConversationStore } from '../../stores';
const mockedFetch = jest.fn();
globalThis.fetch = mockedFetch;
jest.mock('marked', () => ({
    marked: (text) => `<strong>${text.replace(/\*\*/g, '')}</strong>`,
}));
function createJsonResponse(payload) {
    return {
        ok: true,
        json: () => __awaiter(this, void 0, void 0, function* () { return payload; }),
        text: () => __awaiter(this, void 0, void 0, function* () { return JSON.stringify(payload); }),
    };
}
function createSseResponse(events) {
    const encoder = new TextEncoder();
    return {
        ok: true,
        body: (function () {
            return __asyncGenerator(this, arguments, function* () {
                for (const event of events) {
                    const data = typeof event === 'string' ? event : JSON.stringify(event);
                    yield yield __await(encoder.encode(`data: ${data}\n\n`));
                }
            });
        })(),
        text: () => __awaiter(this, void 0, void 0, function* () { return ''; }),
    };
}
describe('ChatClient', () => {
    beforeEach(() => {
        mockedFetch.mockReset();
    });
    it('returns HTML when markdown2Html is true for non-streaming responses', () => __awaiter(void 0, void 0, void 0, function* () {
        const mockResponse = {
            id: 'chatcmpl-123',
            object: 'chat.completion',
            created: 1677652288,
            choices: [
                {
                    index: 0,
                    message: {
                        role: 'assistant',
                        content: '**Hello**',
                    },
                    finish_reason: 'stop',
                },
            ],
            usage: {
                prompt_tokens: 9,
                completion_tokens: 12,
                total_tokens: 21,
            },
        };
        mockedFetch.mockResolvedValue(createJsonResponse(mockResponse));
        const client = new ChatClient({
            apiKey: 'test-key',
            markdown2Html: true,
        });
        const res = yield client.sendMessage('hi');
        expect(res.content).toContain('<strong>Hello</strong>');
    }));
    it('streams incremental content and resolves the final assistant response', () => __awaiter(void 0, void 0, void 0, function* () {
        mockedFetch.mockResolvedValue(createSseResponse([
            {
                id: 'chatcmpl-stream',
                object: 'chat.completion.chunk',
                created: 1677652288,
                model: 'gpt-5-mini',
                choices: [
                    {
                        index: 0,
                        delta: {
                            role: 'assistant',
                            content: 'Hel',
                        },
                    },
                ],
            },
            {
                id: 'chatcmpl-stream',
                object: 'chat.completion.chunk',
                created: 1677652289,
                model: 'gpt-5-mini',
                choices: [
                    {
                        index: 0,
                        delta: {
                            content: 'lo',
                        },
                    },
                ],
            },
            '[DONE]',
        ]));
        const snapshots = [];
        const onProgress = jest.fn((partialResponse) => {
            snapshots.push(partialResponse.content);
        });
        const client = new ChatClient({ apiKey: 'test-key' });
        const res = yield client.sendMessage('Say hello', { onProgress });
        expect(onProgress).toHaveBeenCalledTimes(2);
        expect(snapshots).toEqual(['Hel', 'Hello']);
        expect(res.content).toBe('Hello');
        expect(res.messageId).toBe('chatcmpl-stream');
    }));
    it('normalizes baseURL, uses the modern default model, and preserves raw history content', () => __awaiter(void 0, void 0, void 0, function* () {
        const requestBodies = [];
        const requestUrls = [];
        const responses = [
            {
                id: 'chatcmpl-first',
                object: 'chat.completion',
                created: 1677652288,
                choices: [
                    {
                        index: 0,
                        message: {
                            role: 'assistant',
                            content: 'Nice to meet you, **Ada**.',
                        },
                        finish_reason: 'stop',
                    },
                ],
            },
            {
                id: 'chatcmpl-second',
                object: 'chat.completion',
                created: 1677652290,
                choices: [
                    {
                        index: 0,
                        message: {
                            role: 'assistant',
                            content: 'Your name is Ada.',
                        },
                        finish_reason: 'stop',
                    },
                ],
            },
        ];
        mockedFetch.mockImplementation((url, init) => __awaiter(void 0, void 0, void 0, function* () {
            requestUrls.push(url);
            requestBodies.push(JSON.parse(String(init === null || init === void 0 ? void 0 : init.body)));
            return createJsonResponse(responses.shift());
        }));
        const client = new ChatClient({
            apiKey: 'test-key',
            baseURL: 'https://api.openai.com/v1',
            conversationStore: new InMemoryConversationStore(),
            markdown2Html: true,
        });
        const firstResponse = yield client.sendMessage('My name is **Ada**');
        yield client.sendMessage('What is my name?', {
            parentMessageId: firstResponse.messageId,
        });
        expect(requestUrls[0]).toBe('https://api.openai.com/v1/chat/completions');
        expect(requestBodies[0].model).toBe('gpt-5-mini');
        expect(requestBodies[1].messages.map((message) => message.role)).toEqual([
            'user',
            'assistant',
            'user',
        ]);
        expect(requestBodies[1].messages[0].content).toBe('My name is **Ada**');
        expect(requestBodies[1].messages[1].content).toBe('Nice to meet you, **Ada**.');
        expect(firstResponse.parentMessageId).toBeDefined();
        expect(firstResponse.parentMessageId).not.toBe(firstResponse.messageId);
    }));
    it('is stateless by default and requires an explicit store for follow-up history', () => __awaiter(void 0, void 0, void 0, function* () {
        const requestBodies = [];
        const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
        try {
            mockedFetch.mockImplementation((_url, init) => __awaiter(void 0, void 0, void 0, function* () {
                requestBodies.push(JSON.parse(String(init === null || init === void 0 ? void 0 : init.body)));
                return createJsonResponse({
                    id: 'chatcmpl-first',
                    object: 'chat.completion',
                    created: 1677652288,
                    choices: [
                        {
                            index: 0,
                            message: {
                                role: 'assistant',
                                content: 'Nice to meet you, Ada.',
                            },
                            finish_reason: 'stop',
                        },
                    ],
                });
            }));
            const client = new ChatClient({ apiKey: 'test-key' });
            const firstResponse = yield client.sendMessage('My name is Ada');
            yield expect(client.sendMessage('What is my name?', {
                parentMessageId: firstResponse.messageId,
            })).rejects.toThrow('parentMessageId requires a conversationStore. Pass conversationStore or withContent: true to enable history.');
            expect(requestBodies).toHaveLength(1);
            expect(requestBodies[0].messages.map((message) => message.role)).toEqual([
                'user',
            ]);
        }
        finally {
            consoleErrorSpy.mockRestore();
        }
    }));
    it('sends tool results back with role tool instead of rewriting them as user messages', () => __awaiter(void 0, void 0, void 0, function* () {
        const requestBodies = [];
        const toolCall = {
            id: 'call_weather_1',
            type: 'function',
            function: {
                name: 'get_current_weather',
                arguments: '{"location":"Shanghai"}',
            },
        };
        const responses = [
            {
                id: 'chatcmpl-tool-request',
                object: 'chat.completion',
                created: 1677652288,
                choices: [
                    {
                        index: 0,
                        message: {
                            role: 'assistant',
                            content: null,
                            tool_calls: [toolCall],
                        },
                        finish_reason: 'tool_calls',
                    },
                ],
            },
            {
                id: 'chatcmpl-tool-answer',
                object: 'chat.completion',
                created: 1677652290,
                choices: [
                    {
                        index: 0,
                        message: {
                            role: 'assistant',
                            content: 'It is 22C and sunny.',
                        },
                        finish_reason: 'stop',
                    },
                ],
            },
        ];
        mockedFetch.mockImplementation((_url, init) => __awaiter(void 0, void 0, void 0, function* () {
            requestBodies.push(JSON.parse(String(init === null || init === void 0 ? void 0 : init.body)));
            return createJsonResponse(responses.shift());
        }));
        const client = new ChatClient({
            apiKey: 'test-key',
            conversationStore: new InMemoryConversationStore(),
        });
        const firstResponse = yield client.sendMessage('What is the weather in Shanghai?', {
            requestParams: {
                tools: [
                    {
                        type: 'function',
                        function: {
                            name: 'get_current_weather',
                        },
                    },
                ],
                tool_choice: 'auto',
            },
        });
        yield client.sendMessage('{"temperature":"22","forecast":["sunny"]}', {
            parentMessageId: firstResponse.messageId,
            role: 'tool',
            tool_call_id: toolCall.id,
            name: toolCall.function.name,
        });
        expect(requestBodies[1].messages.map((message) => message.role)).toEqual([
            'user',
            'assistant',
            'tool',
        ]);
        expect(requestBodies[1].messages[1].tool_calls).toEqual([toolCall]);
        expect(requestBodies[1].messages[2]).toMatchObject({
            role: 'tool',
            content: '{"temperature":"22","forecast":["sunny"]}',
            tool_call_id: 'call_weather_1',
            name: 'get_current_weather',
        });
    }));
    it('passes the selected model through to the token counter', () => __awaiter(void 0, void 0, void 0, function* () {
        const observedOptions = [];
        const tokenCounter = {
            count: jest.fn((_text, options) => __awaiter(void 0, void 0, void 0, function* () {
                observedOptions.push(options);
                return 1;
            })),
        };
        mockedFetch.mockResolvedValue(createJsonResponse({
            id: 'chatcmpl-model-aware',
            object: 'chat.completion',
            created: 1677652288,
            choices: [
                {
                    index: 0,
                    message: {
                        role: 'assistant',
                        content: 'Done.',
                    },
                    finish_reason: 'stop',
                },
            ],
        }));
        const client = new ChatClient({
            apiKey: 'test-key',
            tokenCounter,
        });
        yield client.sendMessage('Hello', {
            requestParams: {
                model: 'gpt-4o-mini',
            },
        });
        expect(tokenCounter.count).toHaveBeenCalled();
        expect(observedOptions.every((options) => (options === null || options === void 0 ? void 0 : options.model) === 'gpt-4o-mini')).toBe(true);
    }));
});
