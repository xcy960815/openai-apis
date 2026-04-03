var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
var __rest = (this && this.__rest) || function (s, e) {
    var t = {};
    for (var p in s) if (Object.prototype.hasOwnProperty.call(s, p) && e.indexOf(p) < 0)
        t[p] = s[p];
    if (s != null && typeof Object.getOwnPropertySymbols === "function")
        for (var i = 0, p = Object.getOwnPropertySymbols(s); i < p.length; i++) {
            if (e.indexOf(p[i]) < 0 && Object.prototype.propertyIsEnumerable.call(s, p[i]))
                t[p[i]] = s[p[i]];
        }
    return t;
};
import { ClientCore } from '../core';
const MODEL = 'gpt-5-mini';
export class ChatClient extends ClientCore {
    constructor(options) {
        const { requestParams } = options, coreOptions = __rest(options, ["requestParams"]);
        super(coreOptions);
        this.requestParams = Object.assign({ model: MODEL }, requestParams);
    }
    /**
     * @desc completions 请求路径
     */
    get completionsPath() {
        return '/chat/completions';
    }
    /**
     * @description 构建fetch公共请求参数
     * @param {string} question
     * @param {ChatSendMessageOptions} options
     * @returns {Promise<FetchRequestInit>}
     */
    getFetchRequestInit(currentMessage_1) {
        return __awaiter(this, arguments, void 0, function* (currentMessage, options = {}) {
            const { onProgress, stream = onProgress ? true : false, requestParams } = options;
            const mergedRequestParams = Object.assign(Object.assign({}, this.requestParams), requestParams);
            // 获取用户和gpt历史对话记录
            const { messages, maxTokens } = yield this.getConversationHistory(currentMessage, options, mergedRequestParams.model);
            const body = Object.assign(Object.assign({}, mergedRequestParams), { messages,
                stream, max_tokens: maxTokens });
            const requestInit = {
                method: 'POST',
                body: JSON.stringify(body),
            };
            return requestInit;
        });
    }
    /**
     * @desc 获取答案
     * @param {string} question
     * @param {ChatSendMessageOptions} options
     * @returns {Promise<AssistantConversation>}
     */
    sendMessage(question_1) {
        return __awaiter(this, arguments, void 0, function* (question, options = {}) {
            const { onProgress, stream = onProgress ? true : false } = options;
            // 构建用户消息
            const role = options.role || 'user';
            const userMessage = this.buildConversation(role, question, options);
            if (!userMessage) {
                throw new Error('Failed to build conversation message');
            }
            // 保存用户对话
            yield this.upsertConversation(userMessage);
            // 构建助手消息
            const assistantMessage = this.buildConversation('gpt-assistant', '', Object.assign(Object.assign({}, options), { messageId: userMessage.messageId }));
            let rawContent = '';
            let rawAssistantContent = '';
            // 包装成一个promise 发起请求
            const responseP = new Promise((resolve, reject) => __awaiter(this, void 0, void 0, function* () {
                var _a, _b, _c;
                try {
                    const requestInit = yield this.getFetchRequestInit(userMessage, options);
                    if (stream) {
                        requestInit.onMessage = (data) => {
                            var _a;
                            if (data === '[DONE]') {
                                assistantMessage.content = (assistantMessage.content || '').trim();
                                return resolve(assistantMessage);
                            }
                            const response = JSON.parse(data);
                            assistantMessage.messageId = response.id;
                            if ((_a = response === null || response === void 0 ? void 0 : response.choices) === null || _a === void 0 ? void 0 : _a.length) {
                                const delta = response.choices[0].delta;
                                if (!delta) {
                                    return;
                                }
                                if (delta === null || delta === void 0 ? void 0 : delta.content) {
                                    rawContent += delta.content;
                                    rawAssistantContent = rawContent;
                                    assistantMessage.content = this.transformContent(rawContent);
                                }
                                if (delta === null || delta === void 0 ? void 0 : delta.tool_calls) {
                                    assistantMessage.tool_calls = this.mergeToolCalls(assistantMessage.tool_calls, delta.tool_calls);
                                }
                                assistantMessage.detail = response;
                                if (delta === null || delta === void 0 ? void 0 : delta.role) {
                                    assistantMessage.role = delta.role;
                                }
                                onProgress === null || onProgress === void 0 ? void 0 : onProgress(assistantMessage);
                            }
                        };
                        yield this.request(this.completionsPath, requestInit).catch(reject);
                    }
                    else {
                        // 发送数据请求
                        const response = yield this.request(this.completionsPath, requestInit);
                        const data = yield (response === null || response === void 0 ? void 0 : response.json());
                        if (data === null || data === void 0 ? void 0 : data.id) {
                            assistantMessage.messageId = data.id;
                        }
                        if ((_a = data === null || data === void 0 ? void 0 : data.choices) === null || _a === void 0 ? void 0 : _a.length) {
                            const message = data.choices[0].message;
                            const content = (_b = message === null || message === void 0 ? void 0 : message.content) !== null && _b !== void 0 ? _b : '';
                            rawAssistantContent = (_c = message === null || message === void 0 ? void 0 : message.content) !== null && _c !== void 0 ? _c : null;
                            assistantMessage.content = this.transformContent(content);
                            assistantMessage.role = (message === null || message === void 0 ? void 0 : message.role) || 'assistant';
                            if (message === null || message === void 0 ? void 0 : message.tool_calls) {
                                assistantMessage.tool_calls = message.tool_calls;
                            }
                            if (message === null || message === void 0 ? void 0 : message.function_call) {
                                assistantMessage.function_call = message.function_call;
                            }
                        }
                        assistantMessage.detail = data;
                        resolve(assistantMessage);
                    }
                }
                catch (error) {
                    console.error('OpenAI EventStream error', error);
                    return reject(error);
                }
            })).then((Conversation) => __awaiter(this, void 0, void 0, function* () {
                const historyConversation = Object.assign(Object.assign({}, Conversation), { content: rawAssistantContent });
                return this.upsertConversation(historyConversation).then(() => {
                    return Conversation;
                });
            }));
            return this.clearablePromise(responseP, {
                milliseconds: this.milliseconds,
                message: undefined,
            });
        });
    }
    toChatRequestMessage(message) {
        const requestMessage = {
            role: message.role,
            content: message.content,
        };
        if (message.name) {
            requestMessage.name = message.name;
        }
        if (message.tool_call_id) {
            requestMessage.tool_call_id = message.tool_call_id;
        }
        if (message.tool_calls) {
            requestMessage.tool_calls = message.tool_calls;
        }
        if (message.function_call) {
            requestMessage.function_call = message.function_call;
        }
        return requestMessage;
    }
    mergeToolCalls(currentToolCalls, deltaToolCalls) {
        const nextToolCalls = currentToolCalls ? [...currentToolCalls] : [];
        deltaToolCalls.forEach((toolCall, index) => {
            var _a, _b, _c, _d;
            const existingToolCall = nextToolCalls[index];
            if (!existingToolCall) {
                nextToolCalls[index] = {
                    id: toolCall.id || '',
                    type: toolCall.type || 'function',
                    function: {
                        name: ((_a = toolCall.function) === null || _a === void 0 ? void 0 : _a.name) || '',
                        arguments: ((_b = toolCall.function) === null || _b === void 0 ? void 0 : _b.arguments) || '',
                    },
                };
                return;
            }
            if (toolCall.id) {
                existingToolCall.id = toolCall.id;
            }
            if (toolCall.type) {
                existingToolCall.type = toolCall.type;
            }
            if ((_c = toolCall.function) === null || _c === void 0 ? void 0 : _c.name) {
                existingToolCall.function.name = `${existingToolCall.function.name || ''}${toolCall.function.name}`;
            }
            if ((_d = toolCall.function) === null || _d === void 0 ? void 0 : _d.arguments) {
                existingToolCall.function.arguments = `${existingToolCall.function.arguments || ''}${toolCall.function.arguments}`;
            }
        });
        return nextToolCalls;
    }
    /**
     * @desc 获取会话消息历史
     * @param {Conversation} currentMessage
     * @param {Required<ChatSendMessageOptions>} options
     * @returns {Promise<{ messages: ChatRequestMessage[]; }>}
     */
    getConversationHistory(currentMessage_1) {
        return __awaiter(this, arguments, void 0, function* (currentMessage, options = {}, model = this.requestParams.model) {
            var _a;
            const { systemMessage } = options;
            const maxTokenCount = this.maxModelTokens - this.maxResponseTokens;
            // 上次的会话id
            let parentMessageId = options.parentMessageId;
            // 当前系统和用户消息
            const messages = [];
            const resolvedSystemMessage = systemMessage !== null && systemMessage !== void 0 ? systemMessage : this.systemMessage;
            if (currentMessage.role !== 'system' && resolvedSystemMessage) {
                messages.push({
                    role: 'system',
                    content: resolvedSystemMessage,
                });
            }
            messages.push(this.toChatRequestMessage(currentMessage));
            let tokenCount = 0;
            for (const message of messages) {
                tokenCount += yield this.getTokenCount(this.serializeConversationForTokenCount(message), {
                    model,
                });
            }
            const conversationStore = parentMessageId ? this.requireConversationStore() : undefined;
            const historyInsertIndex = ((_a = messages[0]) === null || _a === void 0 ? void 0 : _a.role) === 'system' ? 1 : 0;
            while (true) {
                // 如果基础 Token 已经超过限制，直接跳出（虽然理论上不应该发生，除非 system/user 极其长）
                if (tokenCount > maxTokenCount) {
                    break;
                }
                if (!parentMessageId) {
                    break;
                }
                if (!conversationStore) {
                    break;
                }
                const parentMessage = yield conversationStore.get(parentMessageId);
                if (!parentMessage) {
                    break;
                }
                const historyConversation = {
                    role: parentMessage.role,
                    content: parentMessage.content,
                };
                if (parentMessage.name) {
                    historyConversation.name = parentMessage.name;
                }
                if (parentMessage.tool_call_id) {
                    historyConversation.tool_call_id = parentMessage.tool_call_id;
                }
                if (parentMessage.tool_calls) {
                    historyConversation.tool_calls = parentMessage.tool_calls;
                }
                if (parentMessage.function_call) {
                    historyConversation.function_call = parentMessage.function_call;
                }
                // 计算当前历史消息的 Token
                const historyTokenCount = yield this.getTokenCount(this.serializeConversationForTokenCount(historyConversation), { model });
                // 如果加上这条历史消息会超出限制，则停止添加
                if (tokenCount + historyTokenCount > maxTokenCount) {
                    break;
                }
                // 累加 Token 并插入消息
                tokenCount += historyTokenCount;
                messages.splice(historyInsertIndex, 0, historyConversation);
                // 上次对话id
                parentMessageId = parentMessage.parentMessageId;
            }
            const maxTokens = Math.max(1, Math.min(this.maxModelTokens - tokenCount, this.maxResponseTokens));
            return { messages, maxTokens };
        });
    }
}
