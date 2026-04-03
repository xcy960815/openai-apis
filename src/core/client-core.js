var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { v4 as uuidv4 } from 'uuid';
import { InMemoryConversationStore } from '../stores';
import { createContentTransformer } from './content-transformer';
import { ChatgptError } from '../errors';
import { Gpt3TokenizerTokenCounter } from '../tokenizers';
import { FetchOpenAITransport } from '../transports';
/**
 * @description 客户端核心运行时，负责组合 transport、store、token counter 等公共能力
 *
 */
export class ClientCore {
    constructor(options) {
        const { apiKey, apiBaseUrl, baseURL, organization, debug, withContent, conversationStore, tokenCounter, transport, maxModelTokens, maxResponseTokens, systemMessage, milliseconds, markdown2Html, transformResponseContent, } = options;
        this.debug = !!debug;
        this.conversationStore =
            conversationStore === false
                ? undefined
                : (conversationStore !== null && conversationStore !== void 0 ? conversationStore : (withContent ? new InMemoryConversationStore() : undefined));
        this.maxModelTokens = maxModelTokens !== null && maxModelTokens !== void 0 ? maxModelTokens : 4096;
        this.maxResponseTokens = maxResponseTokens !== null && maxResponseTokens !== void 0 ? maxResponseTokens : 1000;
        this.tokenCounter = tokenCounter !== null && tokenCounter !== void 0 ? tokenCounter : new Gpt3TokenizerTokenCounter();
        this.systemMessage = (systemMessage === null || systemMessage === void 0 ? void 0 : systemMessage.trim()) ? systemMessage : undefined;
        this.abortController = new AbortController();
        this.milliseconds = milliseconds !== null && milliseconds !== void 0 ? milliseconds : 1000 * 60;
        this.transport =
            transport !== null && transport !== void 0 ? transport : new FetchOpenAITransport({
                apiKey,
                apiBaseUrl,
                baseURL,
                organization,
            });
        this.contentTransformer = createContentTransformer({
            markdown2Html,
            transformResponseContent,
        });
    }
    /**
     * @desc 转换响应内容
     * @param {string} text
     * @returns {string}
     */
    transformContent(text) {
        return this.contentTransformer(text);
    }
    /**
     * @desc 生成随机id
     * @returns {string}
     */
    get uuid() {
        return uuidv4();
    }
    /**
     * @desc 发起 OpenAI-compatible 请求
     */
    request(path, requestInit) {
        return __awaiter(this, void 0, void 0, function* () {
            return this.transport.request(path, requestInit, this.abortController.signal);
        });
    }
    /**
     * @desc 获取token数量
     * @param {string} text
     * @returns {Promise<number>}
     */
    getTokenCount(_text, options) {
        return __awaiter(this, void 0, void 0, function* () {
            return this.tokenCounter.count(_text, options);
        });
    }
    /**
     * @desc 是否启用了会话存储
     */
    hasConversationStore() {
        return !!this.conversationStore;
    }
    /**
     * @desc 获取会话存储
     */
    requireConversationStore() {
        if (!this.conversationStore) {
            throw new ChatgptError('parentMessageId requires a conversationStore. Pass conversationStore or withContent: true to enable history.');
        }
        return this.conversationStore;
    }
    /**
     * @description 构建会话消息
     * @param {"user" | "gpt-assistant"} role
     * @param {string} content
     * @param {BaseSendMessageOptions} option
     * @returns {Conversation}
     */
    buildConversation(role, content, option) {
        if (role === 'user' ||
            role === 'assistant' ||
            role === 'tool' ||
            role === 'function' ||
            role === 'system') {
            return {
                role: role,
                messageId: option.messageId || this.uuid,
                parentMessageId: option.parentMessageId,
                content,
                tool_call_id: option.tool_call_id,
                name: option.name,
            };
        }
        else if (role === 'gpt-assistant') {
            return {
                role: 'assistant',
                messageId: '',
                parentMessageId: option.messageId || this.uuid,
                content,
                detail: null,
            };
        }
        else {
            return undefined;
        }
    }
    /**
     * @desc 获取对话
     * @param {string} id
     * @returns {Promise<Conversation | undefined>}
     */
    getConversation(id) {
        var _a, _b;
        return (_b = (_a = this.conversationStore) === null || _a === void 0 ? void 0 : _a.get(id)) !== null && _b !== void 0 ? _b : Promise.resolve(undefined);
    }
    /**
     * @desc 更新对话
     * @param {Conversation} message
     * @returns {Promise<void>}
     */
    upsertConversation(message) {
        var _a, _b;
        return (_b = (_a = this.conversationStore) === null || _a === void 0 ? void 0 : _a.set(message)) !== null && _b !== void 0 ? _b : Promise.resolve();
    }
    /**
     * @desc 清空消息
     * @returns {Promise<void>}
     */
    clearMessage() {
        var _a, _b;
        return (_b = (_a = this.conversationStore) === null || _a === void 0 ? void 0 : _a.clear()) !== null && _b !== void 0 ? _b : Promise.resolve();
    }
    /**
     * @desc 输出debug参数
     * @param {string} action
     * @param {any[]} args
     * @returns {void}
     */
    debugLog(action, ...args) {
        if (this.debug) {
            console.log(`OpenAI-apis:DEBUG:${action}`, ...args);
        }
    }
    /**
     * @desc 将消息序列化用于 Token 估算，尽量覆盖 tool/function call 元数据
     */
    serializeConversationForTokenCount(message) {
        var _a;
        return JSON.stringify({
            role: message.role,
            content: (_a = message.content) !== null && _a !== void 0 ? _a : '',
            name: message.name,
            tool_call_id: message.tool_call_id,
            tool_calls: message.tool_calls,
            function_call: message.function_call,
        });
    }
    /**
     * @description 清空promise
     */
    clearablePromise(inputPromise, options) {
        const { milliseconds, message } = options;
        let timer;
        const wrappedPromise = new Promise((resolve, reject) => {
            if (milliseconds === Number.POSITIVE_INFINITY) {
                inputPromise.then(resolve, reject);
                return;
            }
            try {
                timer = setTimeout.call(undefined, () => {
                    // 终止请求
                    this.abortController.abort();
                    this.abortController = new AbortController();
                    const errorMessage = message && message.trim()
                        ? message
                        : `Promise timed out after ${milliseconds} milliseconds`;
                    const timeoutError = new ChatgptError(errorMessage);
                    reject(timeoutError);
                }, milliseconds);
            }
            catch (error) {
                reject(error);
            }
            finally {
                inputPromise.then((inputPromiseResult) => {
                    resolve(inputPromiseResult);
                }, (error) => {
                    reject(error);
                });
            }
        });
        /**
         * @desc 默认清除定时器
         */
        const cancelablePromise = wrappedPromise.then((value) => {
            clearTimeout.call(undefined, timer);
            timer = undefined;
            return value;
        }, (error) => {
            clearTimeout.call(undefined, timer);
            timer = undefined;
            throw error;
        });
        return cancelablePromise;
    }
    /**
     * @desc 取消对话
     * @param {string}reson
     * @returns {void}
     */
    cancelConversation(reson) {
        this.abortController.abort(reson);
        this.abortController = new AbortController();
    }
    getModels() {
        return this.request('/models', { method: 'GET' });
    }
}
export { ClientCore as ClientBase };
export { ChatgptError } from '../errors';
