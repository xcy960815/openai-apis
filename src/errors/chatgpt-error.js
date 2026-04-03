/**
 * @desc ChatGPT 错误类
 */
export class ChatgptError extends Error {
    constructor(message, option) {
        super(message);
        if (option) {
            const { status, statusText, url } = option;
            this.status = status;
            this.statusText = statusText;
            this.url = url;
        }
    }
}
