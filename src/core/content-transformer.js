import { marked } from 'marked';
const identityTransformer = (text) => text;
export function createContentTransformer(options) {
    const { markdown2Html, transformResponseContent } = options;
    if (transformResponseContent) {
        return transformResponseContent;
    }
    if (markdown2Html) {
        return (text) => marked(text);
    }
    return identityTransformer;
}
