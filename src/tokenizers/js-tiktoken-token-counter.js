var __awaiter = (this && this.__awaiter) || function (thisArg, _arguments, P, generator) {
    function adopt(value) { return value instanceof P ? value : new P(function (resolve) { resolve(value); }); }
    return new (P || (P = Promise))(function (resolve, reject) {
        function fulfilled(value) { try { step(generator.next(value)); } catch (e) { reject(e); } }
        function rejected(value) { try { step(generator["throw"](value)); } catch (e) { reject(e); } }
        function step(result) { result.done ? resolve(result.value) : adopt(result.value).then(fulfilled, rejected); }
        step((generator = generator.apply(thisArg, _arguments || [])).next());
    });
};
import { Tiktoken } from 'js-tiktoken/lite';
import cl100kBase from 'js-tiktoken/ranks/cl100k_base';
import o200kBase from 'js-tiktoken/ranks/o200k_base';
const O200K_MODEL_PATTERNS = [/^gpt-5/i, /^gpt-4o/i, /^gpt-4\.1/i, /^o[1-9]/i];
export class JsTiktokenTokenCounter {
    constructor() {
        this.cl100kTokenizer = new Tiktoken(cl100kBase);
        this.o200kTokenizer = new Tiktoken(o200kBase);
    }
    count(text, options) {
        return __awaiter(this, void 0, void 0, function* () {
            return this.getTokenizer(options === null || options === void 0 ? void 0 : options.model).encode(text).length;
        });
    }
    getTokenizer(model) {
        const normalizedModel = model === null || model === void 0 ? void 0 : model.trim().toLowerCase();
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
export class Gpt3TokenizerTokenCounter extends JsTiktokenTokenCounter {
}
