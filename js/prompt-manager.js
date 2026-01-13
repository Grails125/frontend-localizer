class PromptManager {
    constructor() {
        this.prompts = [];
        this.STORAGE_KEY = 'localizer_prompts';
        this.DEFAULT_PROMPTS = [{
                id: 'default-general',
                name: '通用翻译',
                description: '适用于大多数前端 UI 文本翻译',
                builtIn: true,
                content: `You are a professional translator and frontend developer.
Translate the following text to Simplified Chinese (zh-CN).

Rules:
1. Translate accurately and naturally for a Chinese UI context.
2. Preserve all variables (e.g. {name}, {{value}}, %s).
3. Preserve all HTML tags and attributes.
4. Do NOT translate technical terms that are commonly used in English (e.g. ID, URL, API).
5. If the text is a technical key or code, return it as is.

Text to translate:
"{text}"`
            },
            {
                id: 'default-vue',
                name: 'Vue 组件优化',
                description: '针对 Vue 单文件组件的翻译，增强对插值语法的保护',
                builtIn: true,
                content: `You are a Vue.js expert. Translate the UI text to Simplified Chinese.

Rules:
1. Preserve {{ mustache }} interpolations exactly.
2. Preserve v-bind, v-on, and other directives.
3. Only translate human-readable text inside tags or attributes.
4. Keep the tone professional and concise.

Content:
"{text}"`
            },
            {
                id: 'default-full-file',
                name: '全文件智能翻译',
                description: '适用于全文件上下文翻译模式',
                builtIn: true,
                content: `You are a professional developer. Translate all user-facing UI text in the following code file to Simplified Chinese (zh-CN).
Rules:
1. DO NOT translate variable names, function names, class names, or IDs.
2. ONLY translate string literals that are likely user-facing (e.g. valid buttons, labels, titles, error messages).
3. Do NOT translate comments unless they are documentation comments.
4. Preserve the original code structure and indentation EXACTLY.
5. Return ONLY the translated code content. Do NOT wrap it in Markdown code blocks.

File Name: {filename}
Code Content:
{content}`
            }
        ];

        this.load();
    }

    load() {
        const stored = localStorage.getItem(this.STORAGE_KEY);
        if (stored) {
            try {
                const parsed = JSON.parse(stored);
                // 合并内置和自定义，确保内置模板始终存在且是最新的（如果需要更新内置逻辑）
                // 这里简单策略：保留自定义，覆盖内置
                this.prompts = this.mergePrompts(parsed);
            } catch (e) {
                console.error('加载提示词失败', e);
                this.prompts = [...this.DEFAULT_PROMPTS];
            }
        } else {
            this.prompts = [...this.DEFAULT_PROMPTS];
        }
    }

    mergePrompts(storedPrompts) {
        const customPrompts = storedPrompts.filter(p => !p.builtIn);
        return [...this.DEFAULT_PROMPTS, ...customPrompts];
    }

    save() {
        localStorage.setItem(this.STORAGE_KEY, JSON.stringify(this.prompts));
    }

    getAll() {
        return this.prompts;
    }

    get(id) {
        return this.prompts.find(p => p.id === id);
    }

    add(prompt) {
        const newPrompt = {
            ...prompt,
            id: 'custom-' + Date.now(),
            builtIn: false
        };
        this.prompts.push(newPrompt);
        this.save();
        return newPrompt;
    }

    update(id, updates) {
        const index = this.prompts.findIndex(p => p.id === id);
        if (index !== -1) {
            const prompt = this.prompts[index];
            if (prompt.builtIn) {
                throw new Error('不能修改内置提示词模板');
            }
            this.prompts[index] = {
                ...prompt,
                ...updates
            };
            this.save();
            return true;
        }
        return false;
    }

    delete(id) {
        const prompt = this.get(id);
        if (prompt && prompt.builtIn) {
            throw new Error('不能删除内置提示词模板');
        }
        const initialLength = this.prompts.length;
        this.prompts = this.prompts.filter(p => p.id !== id);
        if (this.prompts.length !== initialLength) {
            this.save();
            return true;
        }
        return false;
    }
}