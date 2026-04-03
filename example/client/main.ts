import { ChatClient, InMemoryConversationStore } from '../../src/index';

// --- State ---
/**
 * 页面运行时配置，默认值来自 `.env`，也会被设置面板中的用户输入覆盖。
 */
const config = {
    apiKey: import.meta.env.OPENAI_API_KEY || '',
    apiBaseUrl: import.meta.env.OPENAI_API_BASE_URL || 'https://api.openai.com',
    model: import.meta.env.OPENAI_MODEL || 'gpt-5-mini',
    systemMessage: 'You are a helpful assistant.',
    temperature: 0.8,
    maxResponseTokens: 1000,
    markdown2Html: false,
};

/**
 * 开发环境下用于跨域代理 OpenAI-compatible 请求的本地前缀。
 */
const OPENAI_DEV_PROXY_PREFIX = '/api/openai';
/**
 * MiniMax 门户域名；用户填写门户地址时会被自动转换为 API 域名。
 */
const MINIMAX_PORTAL_HOSTNAME = 'platform.minimaxi.com';
/**
 * 被识别为 MiniMax OpenAI-compatible 网关的域名集合。
 */
const MINIMAX_API_HOSTNAMES = new Set(['api.minimaxi.com', 'api.minimax.io']);
/**
 * 当模型列表接口不可用时，提供给 MiniMax 用户的常用模型建议。
 */
const MINIMAX_MODEL_SUGGESTIONS = [
    'MiniMax-M2.7',
    'MiniMax-M2.7-highspeed',
    'MiniMax-M2.5',
    'MiniMax-M2.5-highspeed',
    'MiniMax-M2.1',
    'MiniMax-M2.1-highspeed',
    'MiniMax-M2',
];

/**
 * 当前页面使用的聊天客户端实例，会在配置保存后重新初始化。
 */
let chatClient: ChatClient;
/**
 * 最近一条助手消息的 ID，用于串联多轮上下文。
 */
let parentMessageId: string | undefined = undefined;
/**
 * 当前是否存在进行中的请求，用于控制按钮禁用状态。
 */
let loading = false;
/**
 * 指向当前正在流式输出的助手消息 DOM 节点，便于增量更新内容。
 */
let currentAssistantMessageDiv: HTMLElement | null = null;

/**
 * 规范化用户输入的 Base URL：
 * 1. 去除首尾空格
 * 2. 将 MiniMax 门户地址转换成 API 地址
 * 3. 去掉末尾斜杠和可选的 `/v1`
 *
 * @param apiBaseUrl 用户输入的 API Base URL
 * @returns 适合内部拼接请求路径的标准化地址
 */
function normalizeApiBaseUrl(apiBaseUrl: string): string {
    const trimmedApiBaseUrl = apiBaseUrl.trim();
    if (!trimmedApiBaseUrl) {
        return '';
    }

    try {
        const parsedApiBaseUrl = new URL(trimmedApiBaseUrl);

        if (parsedApiBaseUrl.hostname === MINIMAX_PORTAL_HOSTNAME) {
            parsedApiBaseUrl.hostname = 'api.minimaxi.com';
        }

        return parsedApiBaseUrl.toString().replace(/\/+$/, '').replace(/\/v1$/, '');
    } catch {
        return trimmedApiBaseUrl.replace(/\/+$/, '').replace(/\/v1$/, '');
    }
}

/**
 * 将 Base URL 清洗成更适合显示在输入框中的形式，但保留用户可识别的主机和路径。
 *
 * @param apiBaseUrl 用户输入的 API Base URL
 * @returns 适合回填到输入框中的显示值
 */
function sanitizeApiBaseUrlForDisplay(apiBaseUrl: string): string {
    const trimmedApiBaseUrl = apiBaseUrl.trim();
    if (!trimmedApiBaseUrl) {
        return '';
    }

    try {
        const parsedApiBaseUrl = new URL(trimmedApiBaseUrl);

        if (parsedApiBaseUrl.hostname === MINIMAX_PORTAL_HOSTNAME) {
            parsedApiBaseUrl.hostname = 'api.minimaxi.com';
        }

        return parsedApiBaseUrl.toString().replace(/\/+$/, '');
    } catch {
        return trimmedApiBaseUrl.replace(/\/+$/, '');
    }
}

/**
 * 从 Base URL 中解析主机名，用于按提供商做特殊逻辑判断。
 *
 * @param apiBaseUrl API Base URL
 * @returns 解析成功时返回 hostname，否则返回 `null`
 */
function getApiHostname(apiBaseUrl: string): string | null {
    const normalizedApiBaseUrl = normalizeApiBaseUrl(apiBaseUrl);
    if (!normalizedApiBaseUrl) {
        return null;
    }

    try {
        return new URL(normalizedApiBaseUrl).hostname;
    } catch {
        return null;
    }
}

/**
 * 判断当前 Base URL 是否属于 MiniMax 提供商。
 *
 * @param apiBaseUrl API Base URL
 * @returns 是否为 MiniMax 网关地址
 */
function isMiniMaxApiBaseUrl(apiBaseUrl: string): boolean {
    const hostname = getApiHostname(apiBaseUrl);
    return hostname ? MINIMAX_API_HOSTNAMES.has(hostname) : false;
}

/**
 * 解析真正用于请求的 Base URL。
 * 开发环境下如果目标域名跨源，则自动切换到 Vite 本地代理前缀。
 *
 * @param apiBaseUrl 用户输入的 API Base URL
 * @returns 可直接用于 `ChatClient` 的请求地址
 */
function resolveApiBaseUrl(apiBaseUrl: string): string {
    const normalizedApiBaseUrl = normalizeApiBaseUrl(apiBaseUrl);
    if (!normalizedApiBaseUrl || !import.meta.env.DEV) {
        return normalizedApiBaseUrl;
    }

    try {
        const parsedApiBaseUrl = new URL(normalizedApiBaseUrl);
        if (parsedApiBaseUrl.origin === window.location.origin) {
            return normalizedApiBaseUrl;
        }

        return `${window.location.origin}${OPENAI_DEV_PROXY_PREFIX}/${encodeURIComponent(normalizedApiBaseUrl)}`;
    } catch {
        return normalizedApiBaseUrl;
    }
}

// --- DOM Elements ---
/**
 * 设置面板的展开/收起按钮。
 */
const settingsToggle = document.getElementById('settings-toggle') as HTMLButtonElement;
/**
 * 配置面板容器。
 */
const settingsPanel = document.getElementById('settings-panel') as HTMLDivElement;
/**
 * 保存当前设置的按钮。
 */
const saveSettingsBtn = document.getElementById('save-settings') as HTMLButtonElement;
/**
 * 刷新模型列表的按钮。
 */
const refreshModelsBtn = document.getElementById('refresh-models') as HTMLButtonElement;
/**
 * 切换 API Key 明文/密文显示的按钮。
 */
const toggleApiKeyVisibilityBtn = document.getElementById(
    'toggle-apiKey-visibility',
) as HTMLButtonElement;

/**
 * API Key 输入框。
 */
const apiKeyInput = document.getElementById('config-apiKey') as HTMLInputElement;
/**
 * API Base URL 输入框。
 */
const apiBaseUrlInput = document.getElementById('config-apiBaseUrl') as HTMLInputElement;
/**
 * 模型名称输入框。
 */
const modelInput = document.getElementById('config-model') as HTMLInputElement;
/**
 * 模型候选列表容器。
 */
const modelOptions = document.getElementById('config-model-options') as HTMLDataListElement;
/**
 * 系统提示词输入框。
 */
const systemMessageInput = document.getElementById('config-systemMessage') as HTMLTextAreaElement;
/**
 * 温度滑块输入框。
 */
const temperatureInput = document.getElementById('config-temperature') as HTMLInputElement;
/**
 * 最大输出 Token 输入框。
 */
const maxTokensInput = document.getElementById('config-maxTokens') as HTMLInputElement;
/**
 * 温度数值展示区域。
 */
const tempDisplay = document.getElementById('temp-display') as HTMLSpanElement;

/**
 * 聊天消息列表容器。
 */
const messagesContainer = document.getElementById('messages-container') as HTMLDivElement;
/**
 * 用户消息输入框。
 */
const inputMessage = document.getElementById('input-message') as HTMLTextAreaElement;
/**
 * 发送消息按钮。
 */
const sendBtn = document.getElementById('send-btn') as HTMLButtonElement;
/**
 * 取消当前请求按钮。
 */
const cancelBtn = document.getElementById('cancel-btn') as HTMLButtonElement;

/**
 * 切换 API Key 输入框的可见性，并同步按钮的可访问性属性。
 *
 * @param isVisible 是否以明文形式显示 API Key
 */
function setApiKeyVisibility(isVisible: boolean) {
    apiKeyInput.type = isVisible ? 'text' : 'password';
    toggleApiKeyVisibilityBtn.textContent = '👁️';
    toggleApiKeyVisibilityBtn.title = isVisible ? 'Hide API Key' : 'Show API Key';
    toggleApiKeyVisibilityBtn.setAttribute('aria-label', isVisible ? 'Hide API Key' : 'Show API Key');
    toggleApiKeyVisibilityBtn.setAttribute('aria-pressed', String(isVisible));
}

/**
 * 向模型 datalist 中追加一个去重后的候选项。
 *
 * @param modelName 需要追加的模型名
 */
function appendModelOption(modelName: string) {
    const normalizedModelName = modelName.trim();
    if (!normalizedModelName) {
        return;
    }

    const hasExistingOption = Array.from(modelOptions.options).some(
        (option) => option.value === normalizedModelName,
    );
    if (hasExistingOption) {
        return;
    }

    const option = document.createElement('option');
    option.value = normalizedModelName;
    modelOptions.appendChild(option);
}

/**
 * 用新的模型候选集整体替换当前 datalist，并保留当前输入值。
 *
 * @param modelNames 最新的模型名称列表
 * @param currentModelName 当前输入框中的模型名
 */
function replaceModelOptions(modelNames: string[], currentModelName = '') {
    const normalizedModelNames = Array.from(
        new Set(
            modelNames
                .map((modelName) => modelName.trim())
                .filter((modelName) => modelName.length > 0),
        ),
    );

    modelOptions.innerHTML = '';
    normalizedModelNames.forEach((modelName) => {
        appendModelOption(modelName);
    });

    appendModelOption(currentModelName);
}

/**
 * 根据当前提供商同步模型候选项。
 * MiniMax 优先使用本地推荐列表，其他提供商保留当前模型值。
 */
function syncProviderModelOptions() {
    const currentModelName = modelInput.value.trim() || config.model;

    if (isMiniMaxApiBaseUrl(apiBaseUrlInput.value)) {
        replaceModelOptions(MINIMAX_MODEL_SUGGESTIONS, currentModelName);
        return;
    }

    replaceModelOptions([currentModelName], currentModelName);
}

/**
 * 根据提供商类型和错误上下文生成更友好的模型拉取失败提示。
 *
 * @param apiBaseUrl 当前使用的 Base URL
 * @param error 拉取模型列表时抛出的错误对象
 * @returns 面向用户的错误提示文案
 */
function getModelFetchFailureMessage(apiBaseUrl: string, error: unknown): string {
    if (isMiniMaxApiBaseUrl(apiBaseUrl)) {
        return 'MiniMax 请使用 https://api.minimaxi.com/v1，并手动输入模型名；这个提供商通常不能直接通过 /v1/models 拉取模型列表。';
    }

    if (typeof error === 'object' && error !== null && 'status' in error) {
        const { status } = error as { status?: unknown };
        if (status === 404) {
            return '当前提供商没有暴露 /v1/models，请手动输入模型名。';
        }
    }

    return 'Failed to fetch models. Check API Key and Base URL.';
}

// --- Initialization ---
/**
 * 将当前配置回填到设置面板，并同步初始 UI 状态。
 */
function initConfigUI() {
    apiKeyInput.value = config.apiKey;
    setApiKeyVisibility(false);
    apiBaseUrlInput.value = sanitizeApiBaseUrlForDisplay(config.apiBaseUrl);

    syncProviderModelOptions();
    modelInput.value = config.model;

    systemMessageInput.value = config.systemMessage;
    temperatureInput.value = config.temperature.toString();
    maxTokensInput.value = config.maxResponseTokens.toString();
    tempDisplay.textContent = config.temperature.toString();
}

/**
 * 使用当前配置重新创建聊天客户端实例。
 */
function initClient() {
    chatClient = new ChatClient({
        apiKey: config.apiKey,
        apiBaseUrl: resolveApiBaseUrl(config.apiBaseUrl),
        conversationStore: new InMemoryConversationStore(),
        milliseconds: 60000,
        systemMessage: config.systemMessage,
        maxResponseTokens: config.maxResponseTokens,
        markdown2Html: config.markdown2Html,
        requestParams: {
            model: config.model,
            temperature: config.temperature,
        },
    });
}

// --- UI Helpers ---
/**
 * 将消息列表滚动到底部，确保最新消息始终可见。
 */
function scrollToBottom() {
    messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

/**
 * 更新消息节点内容，并根据配置决定使用纯文本还是 HTML 渲染。
 *
 * @param target 目标内容节点
 * @param content 要显示的文本内容
 * @param allowHtml 是否允许按 HTML 方式写入内容
 */
function setMessageContent(target: HTMLElement, content: string, allowHtml = config.markdown2Html) {
    if (allowHtml) {
        target.innerHTML = content;
    } else {
        target.textContent = content;
    }
}

/**
 * 创建一条消息气泡元素，但不直接插入到消息列表中。
 *
 * @param role 消息角色，仅用于控制 UI 样式和标签文案
 * @param content 初始内容
 * @param allowHtml 是否允许按 HTML 渲染内容
 * @returns 完整的消息节点
 */
function createMessageElement(role: 'user' | 'assistant', content: string, allowHtml = false): HTMLElement {
    const msgDiv = document.createElement('div');
    msgDiv.className = `message ${role}`;
    
    const roleLabel = document.createElement('div');
    roleLabel.className = 'role-label';
    roleLabel.textContent = role === 'user' ? 'You' : 'Assistant';
    
    const contentDiv = document.createElement('div');
    contentDiv.className = 'content';
    setMessageContent(contentDiv, content, allowHtml);
    
    msgDiv.appendChild(roleLabel);
    msgDiv.appendChild(contentDiv);
    
    return msgDiv;
}

/**
 * 将消息插入聊天列表，并返回消息内容节点，方便后续流式更新。
 *
 * @param role 消息角色
 * @param content 初始内容
 * @param allowHtml 是否允许按 HTML 渲染内容
 * @returns 消息中的内容节点
 */
function appendMessage(role: 'user' | 'assistant', content: string, allowHtml = false): HTMLElement {
    const msgEl = createMessageElement(role, content, allowHtml);
    messagesContainer.appendChild(msgEl);
    scrollToBottom();
    return msgEl.querySelector('.content') as HTMLElement;
}

/**
 * 切换全局加载状态，并同步发送/取消按钮的可用性。
 *
 * @param isLoading 是否处于请求中
 */
function updateLoadingState(isLoading: boolean) {
    loading = isLoading;
    sendBtn.disabled = isLoading;
    cancelBtn.disabled = !isLoading;
}

// --- Actions ---
/**
 * 从当前提供商拉取模型列表，并刷新模型候选项。
 * 如果目标提供商不支持 `/v1/models`，则回退为保留当前模型输入。
 *
 * @param showSuccessMessage 是否在成功时弹出提示
 */
async function fetchModels(showSuccessMessage = true) {
    const currentModelName = modelInput.value.trim() || config.model;
    const apiBaseUrl = apiBaseUrlInput.value;

    if (isMiniMaxApiBaseUrl(apiBaseUrl)) {
        replaceModelOptions(MINIMAX_MODEL_SUGGESTIONS, currentModelName);
        if (showSuccessMessage) {
            alert('MiniMax 需要手动填写模型名，已为你填入常用模型建议。');
        }
        return;
    }

    try {
        // Temporarily init client with current UI values to ensure key is correct
        const tempClient = new ChatClient({
            apiKey: apiKeyInput.value,
            apiBaseUrl: resolveApiBaseUrl(apiBaseUrl),
            milliseconds: 60000,
            requestParams: { model: 'gpt-5-mini' } // dummy
        });

        const res = await tempClient.getModels();
        if (res) {
            const contentType = res.headers.get('content-type') || '';
            if (!contentType.toLowerCase().includes('application/json')) {
                const bodyPreview = (await res.text()).slice(0, 200);
                throw new Error(
                    `Model list endpoint returned a non-JSON response (${contentType || 'unknown content-type'}): ${bodyPreview}`,
                );
            }

            const data = await res.json();
            if (data && Array.isArray(data.data)) {
                const fetchedModelNames = data.data
                    .map((item) => item?.id)
                    .filter((item): item is string => typeof item === 'string' && item.trim().length > 0);
                replaceModelOptions(fetchedModelNames, currentModelName);
                modelInput.value = currentModelName;

                if (showSuccessMessage) {
                    alert('Models refreshed!');
                }
                return;
            }
        }
    } catch (error) {
        replaceModelOptions([currentModelName], currentModelName);
        const failureMessage = getModelFetchFailureMessage(apiBaseUrl, error);
        if (failureMessage.includes('/v1/models')) {
            console.warn('Model listing is unavailable for this provider:', error);
        } else {
            console.error('Failed to fetch models:', error);
        }
        if (showSuccessMessage) {
            alert(failureMessage);
        }
    }
}

/**
 * 发送用户输入的消息，并处理流式输出、错误展示和上下文 ID 更新。
 */
async function sendMessage() {
    const text = inputMessage.value.trim();
    if (!text || loading) return;

    inputMessage.value = '';
    updateLoadingState(true);

    // User Message
    appendMessage('user', text);

    // Assistant Placeholder
    currentAssistantMessageDiv = appendMessage('assistant', 'Thinking...');

    try {
        const res = await chatClient.sendMessage(text, {
            parentMessageId,
            onProgress: (partialResponse) => {
                if (currentAssistantMessageDiv && partialResponse.content) {
                    setMessageContent(currentAssistantMessageDiv, partialResponse.content);
                    scrollToBottom();
                }
            },
        });
        parentMessageId = res.messageId;
        if (currentAssistantMessageDiv) {
            setMessageContent(currentAssistantMessageDiv, res.content || '');
        }
    } catch (error: any) {
        console.error(error);
        if (currentAssistantMessageDiv) {
            const isAborted = error.message && (error.message.includes('aborted') || error.name === 'AbortError');
            const currentContent = currentAssistantMessageDiv.textContent || '';

            if (isAborted) {
                if (currentContent && currentContent !== 'Thinking...') {
                    setMessageContent(currentAssistantMessageDiv, `${currentContent}\n(Request cancelled)`);
                } else {
                    setMessageContent(currentAssistantMessageDiv, 'Request cancelled.');
                }
            } else {
                setMessageContent(currentAssistantMessageDiv, `Error: ${error.message}`);
            }
        }
    } finally {
        updateLoadingState(false);
        currentAssistantMessageDiv = null;
        scrollToBottom();
    }
}

/**
 * 主动取消当前会话请求，并恢复按钮状态。
 */
function cancelConversation() {
    chatClient.cancelConversation('Request cancelled by user');
    updateLoadingState(false);
}

// --- Event Listeners ---
settingsToggle.addEventListener('click', () => {
    settingsPanel.classList.toggle('active');
});

temperatureInput.addEventListener('input', () => {
    tempDisplay.textContent = temperatureInput.value;
});

saveSettingsBtn.addEventListener('click', () => {
    config.apiKey = apiKeyInput.value;
    config.apiBaseUrl = sanitizeApiBaseUrlForDisplay(apiBaseUrlInput.value);
    config.model = modelInput.value.trim() || config.model;
    config.systemMessage = systemMessageInput.value;
    config.temperature = parseFloat(temperatureInput.value);
    config.maxResponseTokens = parseInt(maxTokensInput.value);

    apiBaseUrlInput.value = config.apiBaseUrl;
    syncProviderModelOptions();
    initClient();
    settingsPanel.classList.remove('active');
    alert('Settings applied!');
});

refreshModelsBtn.addEventListener('click', () => {
    void fetchModels();
});

toggleApiKeyVisibilityBtn.addEventListener('click', () => {
    setApiKeyVisibility(apiKeyInput.type === 'password');
});

apiBaseUrlInput.addEventListener('change', () => {
    const sanitizedApiBaseUrl = sanitizeApiBaseUrlForDisplay(apiBaseUrlInput.value);
    if (sanitizedApiBaseUrl) {
        apiBaseUrlInput.value = sanitizedApiBaseUrl;
    }
    syncProviderModelOptions();
});

sendBtn.addEventListener('click', sendMessage);

cancelBtn.addEventListener('click', cancelConversation);

inputMessage.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
    }
});

// --- Start ---
initConfigUI();
initClient();
// Auto fetch models on load
fetchModels(false);
