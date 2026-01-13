// 翻译引擎 - 修复版
class Translator {

    constructor(mode = 'dictionary', apiConfig = {}, dictionaryLoader = null) {
        this.mode = mode;
        this.apiConfig = apiConfig;
        this.dictionaryLoader = dictionaryLoader;
        this.currentPromptTemplate = null; // 当前提示词模板
        this.translationCache = new Map();
        this.stats = {
            totalTranslations: 0,
            cacheHits: 0,
            apiCalls: 0,
            dictionaryHits: 0
        };
    }

    // 设置提示词模板
    setPrompt(template) {
        this.currentPromptTemplate = template;
    }

    // ... (中间代码保持不变) ...

    // 使用 AI API 翻译
    async translateWithAI(text) {
        if (!text) return text;

        const {
            protocol,
            baseUrl,
            apiKey,
            model
        } = this.apiConfig;

        // 构建 Prompt
        let prompt;
        if (this.currentPromptTemplate) {
            // 使用自定义模板
            prompt = this.currentPromptTemplate.replace('{text}', text).replace('{filename}', 'snippet');
        } else {
            // 默认 Prompt
            prompt = `Translate the following text to Simplified Chinese (zh-CN). Maintain technical context. Return ONLY the translation, no explanation. Text: "${text}"`;
        }

        try {
            this.stats.apiCalls++;
            let response;
            let result;

            if (protocol === 'openai') {
                // OpenAI 兼容协议
                let url = baseUrl.endsWith('/') ? baseUrl + 'chat/completions' : baseUrl + '/chat/completions';

                response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${apiKey}`
                    },
                    body: JSON.stringify({
                        model: model,
                        messages: [{
                            role: 'user',
                            content: prompt
                        }]
                    })
                });

                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const data = await response.json();
                result = data.choices[0].message.content;
            } else if (protocol === 'anthropic') {
                // Anthropic 协议
                let url = baseUrl;
                if (!url.endsWith('/v1/messages') && !url.endsWith('/messages')) {
                    url = url.endsWith('/') ? url + 'v1/messages' : url + '/v1/messages';
                }

                response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-api-key': apiKey,
                        'anthropic-version': '2023-06-01'
                    },
                    body: JSON.stringify({
                        model: model,
                        messages: [{
                            role: 'user',
                            content: prompt
                        }],
                        max_tokens: 1024
                    })
                });

                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const data = await response.json();
                result = data.content[0].text;
            } else if (protocol === 'gemini') {
                // Gemini REST API
                let base = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
                const url = `${base}/v1beta/models/${model}:generateContent?key=${apiKey}`;

                response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        contents: [{
                            parts: [{
                                text: prompt
                            }]
                        }]
                    })
                });

                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const data = await response.json();

                if (data.candidates && data.candidates.length > 0) {
                    result = data.candidates[0].content.parts[0].text;
                }
            }

            return result ? result.trim() : text;

        } catch (e) {
            console.error('AI API Error:', e);
            // 失败时回退到字典翻译
            return this.translateWithDictionary(text);
        }
    }

    // ... (中间代码) ...

    // 全文件 AI 翻译
    async translateWholeFileAI(content, filename) {
        if (!content) return content;

        const {
            protocol,
            baseUrl,
            apiKey,
            model
        } = this.apiConfig;

        // 构建 Prompt
        let prompt;
        if (this.currentPromptTemplate) {
            // 使用自定义模板，替换变量
            // 注意：全文件模式下，内容是 {content} 或 {text} (为了兼容)
            prompt = this.currentPromptTemplate
                .replace('{text}', content)
                .replace('{content}', content)
                .replace('{filename}', filename);
        } else {
            // 默认全文件 Prompt
            prompt = `You are a professional developer. Translate all user-facing UI text in the following code file to Simplified Chinese (zh-CN).
Rules:
1. DO NOT translate variable names, function names, class names, or IDs.
2. ONLY translate string literals that are likely user-facing (e.g. valid buttons, labels, titles, error messages).
3. Do NOT translate comments unless they are documentation comments.
4. Preserve the original code structure and indentation EXACTLY.
5. Return ONLY the translated code content. Do NOT wrap it in Markdown code blocks (e.g. no \`\`\`html).
6. File Name: ${filename}

Code Content:
${content}`;
        }

        try {
            this.stats.apiCalls++;
            let result = content;

            if (protocol === 'openai') {
                let url = baseUrl.endsWith('/') ? baseUrl + 'chat/completions' : baseUrl + '/chat/completions';

                const response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${apiKey}`
                    },
                    body: JSON.stringify({
                        model: model,
                        messages: [{
                            role: 'user',
                            content: prompt
                        }],
                        max_tokens: 4096
                    })
                });

                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const data = await response.json();
                result = data.choices[0].message.content;
            } else if (protocol === 'anthropic') {
                let url = baseUrl;
                if (!url.endsWith('/v1/messages') && !url.endsWith('/messages')) {
                    url = url.endsWith('/') ? url + 'v1/messages' : url + '/v1/messages';
                }

                const response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-api-key': apiKey,
                        'anthropic-version': '2023-06-01'
                    },
                    body: JSON.stringify({
                        model: model,
                        messages: [{
                            role: 'user',
                            content: prompt
                        }],
                        max_tokens: 4096
                    })
                });

                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const data = await response.json();
                result = data.content[0].text;
            } else if (protocol === 'gemini') {
                let base = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
                const url = `${base}/v1beta/models/${model}:generateContent?key=${apiKey}`;

                const response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        contents: [{
                            parts: [{
                                text: prompt
                            }]
                        }]
                    })
                });

                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const data = await response.json();

                if (data.candidates && data.candidates.length > 0) {
                    result = data.candidates[0].content.parts[0].text;
                }
            }

            return this.stripMarkdown(result);

        } catch (e) {
            console.error('Full File AI Error:', e);
            return content; // 失败返回原内容
        }
    }
    async translate(text) {
        if (!text || typeof text !== 'string' || text.trim() === '') {
            return text;
        }

        // 检查缓存
        if (this.translationCache.has(text)) {
            this.stats.cacheHits++;
            return this.translationCache.get(text);
        }

        let translated;
        if (this.mode === 'dictionary') {
            translated = this.translateWithDictionary(text);
        } else if (this.mode === 'ai') {
            translated = await this.translateWithAI(text);
        }

        // 缓存结果
        if (translated && translated !== text) {
            this.translationCache.set(text, translated);
            this.stats.totalTranslations++;
        }

        return translated || text;
    }

    // 使用内置字典翻译（支持多词典系统）
    translateWithDictionary(text) {
        // 1. 优先使用多词典系统（如果可用）
        if (this.dictionaryLoader) {
            const dictTranslation = this.dictionaryLoader.translate(text);
            if (dictTranslation) {
                this.stats.dictionaryHits++;
                return dictTranslation;
            }
        }

        // 2. 回退到内置词典（直接匹配）
        if (TRANSLATION_DICTIONARY[text]) {
            return TRANSLATION_DICTIONARY[text];
        }

        // 3. 不区分大小写匹配
        const lowerText = text.toLowerCase();
        for (const [key, value] of Object.entries(TRANSLATION_DICTIONARY)) {
            if (key.toLowerCase() === lowerText) {
                return value;
            }
        }

        // 4. 部分匹配（使用多词典系统）
        if (this.dictionaryLoader) {
            return this.partialMatchWithDictionaryLoader(text);
        }

        // 5. 回退到原有的部分匹配逻辑
        return this.partialMatchWithBuiltin(text);
    }

    // 使用多词典系统进行部分匹配
    partialMatchWithDictionaryLoader(text) {
        let result = text;
        let hasTranslation = false;

        // 获取所有已启用词典的词条
        const allEntries = this.getAllDictionaryEntries();

        // 按长度排序（先匹配长词）
        const sortedEntries = allEntries.sort((a, b) => b.source.length - a.source.length);

        for (const {
                source,
                target
            } of sortedEntries) {
            const regex = new RegExp(`\\b${this.escapeRegex(source)}\\b`, 'gi');
            const newResult = result.replace(regex, (match) => {
                hasTranslation = true;
                return target;
            });
            result = newResult;
        }

        return hasTranslation ? result : text;
    }

    // 获取所有词典的词条（按优先级）
    getAllDictionaryEntries() {
        if (!this.dictionaryLoader) return [];

        const entries = [];
        const dictionaries = this.dictionaryLoader.getAllDictionaries()
            .filter(d => d.enabled)
            .sort((a, b) => a.priority - b.priority);

        for (const dict of dictionaries) {
            for (const [source, target] of Object.entries(dict.data)) {
                entries.push({
                    source,
                    target,
                    priority: dict.priority
                });
            }
        }

        return entries;
    }

    // 使用内置词典进行部分匹配
    partialMatchWithBuiltin(text) {
        let result = text;
        let hasTranslation = false;
        const sortedKeys = Object.keys(TRANSLATION_DICTIONARY).sort((a, b) => b.length - a.length);

        for (const key of sortedKeys) {
            const regex = new RegExp(`\\b${this.escapeRegex(key)}\\b`, 'gi');
            const newResult = result.replace(regex, (match) => {
                hasTranslation = true;
                return TRANSLATION_DICTIONARY[key];
            });
            result = newResult;
        }

        return hasTranslation ? result : text;
    }

    // 使用 AI API 翻译
    async translateWithAI(text) {
        if (!text) return text;

        const {
            protocol,
            baseUrl,
            apiKey,
            model
        } = this.apiConfig;
        const prompt = `Translate the following text to Simplified Chinese (zh-CN). Maintain technical context. Return ONLY the translation, no explanation. Text: "${text}"`;

        try {
            this.stats.apiCalls++;
            let response;
            let result;

            if (protocol === 'openai') {
                // OpenAI 兼容协议
                let url = baseUrl.endsWith('/') ? baseUrl + 'chat/completions' : baseUrl + '/chat/completions';

                response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${apiKey}`
                    },
                    body: JSON.stringify({
                        model: model,
                        messages: [{
                            role: 'user',
                            content: prompt
                        }]
                    })
                });

                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const data = await response.json();
                result = data.choices[0].message.content;
            } else if (protocol === 'anthropic') {
                // Anthropic 协议
                let url = baseUrl;
                if (!url.endsWith('/v1/messages') && !url.endsWith('/messages')) {
                    url = url.endsWith('/') ? url + 'v1/messages' : url + '/v1/messages';
                }

                response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-api-key': apiKey,
                        'anthropic-version': '2023-06-01'
                    },
                    body: JSON.stringify({
                        model: model,
                        messages: [{
                            role: 'user',
                            content: prompt
                        }],
                        max_tokens: 1024
                    })
                });

                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const data = await response.json();
                result = data.content[0].text;
            } else if (protocol === 'gemini') {
                // Gemini REST API
                let base = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
                const url = `${base}/v1beta/models/${model}:generateContent?key=${apiKey}`;

                response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        contents: [{
                            parts: [{
                                text: prompt
                            }]
                        }]
                    })
                });

                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const data = await response.json();

                if (data.candidates && data.candidates.length > 0) {
                    result = data.candidates[0].content.parts[0].text;
                }
            }

            return result ? result.trim() : text;

        } catch (e) {
            console.error('AI API Error:', e);
            // 失败时回退到字典翻译
            return this.translateWithDictionary(text);
        }
    }

    // 批量翻译
    async translateBatch(texts) {
        const results = [];
        for (const text of texts) {
            results.push(await this.translate(text));
        }
        return results;
    }

    // 改进的文本提取 - 更宽松的策略
    extractTranslatableText(content, fileType) {
        const texts = new Set();

        if (fileType === 'html') {
            // 提取HTML标签之间的文本
            const textRegex = />([^<]+)</g;
            let match;
            while ((match = textRegex.exec(content)) !== null) {
                const text = match[1].trim();
                if (text && text.length > 0) {
                    // 分割多个词
                    const words = text.split(/\s+/);
                    for (const word of words) {
                        const cleaned = word.trim();
                        if (this.isTranslatable(cleaned)) {
                            texts.add(cleaned);
                        }
                    }
                    // 也添加完整文本
                    if (this.isTranslatable(text)) {
                        texts.add(text);
                    }
                }
            }

            // 提取HTML属性
            const attrRegex = /(title|alt|placeholder|aria-label|value)=["']([^"']+)["']/gi;
            while ((match = attrRegex.exec(content)) !== null) {
                const text = match[2].trim();
                if (this.isTranslatable(text)) {
                    texts.add(text);
                }
            }
        } else if (fileType === 'js') {
            // 提取JavaScript字符串 - 改进的正则
            // 双引号字符串
            const doubleQuoteRegex = /"([^"\\]*(\\.[^"\\]*)*)"/g;
            let match;
            while ((match = doubleQuoteRegex.exec(content)) !== null) {
                const text = match[1].trim();
                if (this.isTranslatable(text)) {
                    texts.add(text);
                }
            }

            // 单引号字符串
            const singleQuoteRegex = /'([^'\\]*(\\.[^'\\]*)*)'/g;
            while ((match = singleQuoteRegex.exec(content)) !== null) {
                const text = match[1].trim();
                if (this.isTranslatable(text)) {
                    texts.add(text);
                }
            }

            // 模板字符串（简单情况）
            const templateRegex = /`([^`]+)`/g;
            while ((match = templateRegex.exec(content)) !== null) {
                const text = match[1].trim();
                // 排除包含${}的模板字符串
                if (!text.includes('${') && this.isTranslatable(text)) {
                    texts.add(text);
                }
            }
        } else if (fileType === 'json') {
            // 提取JSON中的值
            try {
                const obj = JSON.parse(content);
                this.extractFromObject(obj, texts);
            } catch (e) {
                console.error('JSON解析失败:', e);
            }
        }

        console.log(`提取到 ${texts.size} 个可翻译文本`);
        return Array.from(texts);
    }

    // 从对象中提取可翻译文本
    extractFromObject(obj, texts) {
        if (typeof obj === 'string' && this.isTranslatable(obj)) {
            texts.add(obj);
        } else if (Array.isArray(obj)) {
            obj.forEach(item => this.extractFromObject(item, texts));
        } else if (typeof obj === 'object' && obj !== null) {
            Object.values(obj).forEach(value => this.extractFromObject(value, texts));
        }
    }

    // 改进的可翻译判断 - 更宽松
    isTranslatable(text) {
        if (!text || typeof text !== 'string') return false;

        const trimmed = text.trim();
        if (trimmed.length === 0) return false;

        // 排除纯数字
        if (/^\d+$/.test(trimmed)) return false;

        // 排除纯符号
        if (/^[^\w\s]+$/.test(trimmed)) return false;

        // 排除URL
        if (/^https?:\/\//.test(trimmed)) return false;

        // 排除文件路径
        if (/^[./\\]/.test(trimmed) || trimmed.includes('\\') || trimmed.includes('/')) return false;

        // 排除CSS类名、ID等
        if (/^[.#][\w-]+$/.test(trimmed)) return false;

        // 排除单个字符（除非是常见单词）
        if (trimmed.length === 1 && !/^[a-zA-Z]$/.test(trimmed)) return false;

        // 必须包含字母
        if (!/[a-zA-Z]/.test(trimmed)) return false;

        // 排除看起来像变量名的（全小写无空格或驼峰命名）
        if (/^[a-z][a-zA-Z0-9]*$/.test(trimmed) && trimmed.length < 4) return false;

        return true;
    }

    // 改进的内容替换
    async replaceInContent(content, fileType) {
        console.log(`开始处理 ${fileType} 文件`);

        let result = content;
        const texts = this.extractTranslatableText(content, fileType);

        console.log(`找到 ${texts.length} 个待翻译文本`);

        // 按长度排序，先替换长文本
        const sortedTexts = texts.sort((a, b) => b.length - a.length);

        let translatedCount = 0;
        for (const text of sortedTexts) {
            const translated = await this.translate(text);
            if (translated && translated !== text) {
                // 使用更精确的替换
                const escapedText = this.escapeRegex(text);

                if (fileType === 'html') {
                    // HTML中的文本替换
                    const regex = new RegExp(`(>\\s*)(${escapedText})(\\s*<)`, 'g');
                    result = result.replace(regex, `$1${translated}$3`);

                    // 属性值替换
                    const attrRegex = new RegExp(`((?:title|alt|placeholder|aria-label|value)=["'])${escapedText}(["'])`, 'gi');
                    result = result.replace(attrRegex, `$1${translated}$2`);
                } else if (fileType === 'js') {
                    // JavaScript字符串替换
                    const doubleQuoteRegex = new RegExp(`"${escapedText}"`, 'g');
                    result = result.replace(doubleQuoteRegex, `"${translated}"`);

                    const singleQuoteRegex = new RegExp(`'${escapedText}'`, 'g');
                    result = result.replace(singleQuoteRegex, `'${translated}'`);
                } else {
                    // 通用替换
                    const regex = new RegExp(escapedText, 'g');
                    result = result.replace(regex, translated);
                }

                translatedCount++;
            }
        }

        console.log(`成功翻译 ${translatedCount} 个文本`);
        return result;
    }

    // 转义正则表达式特殊字符
    escapeRegex(str) {
        return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    // 获取统计信息
    getStats() {
        return {
            ...this.stats,
            cacheSize: this.translationCache.size
        };
    }

    // 重置统计
    resetStats() {
        this.stats = {
            totalTranslations: 0,
            cacheHits: 0,
            apiCalls: 0
        };
        this.translationCache.clear();
    }
    // 全文件 AI 翻译
    async translateWholeFileAI(content, filename) {
        if (!content) return content;

        const {
            protocol,
            baseUrl,
            apiKey,
            model
        } = this.apiConfig;

        // 构建 Prompt - 强调保留代码结构
        const prompt = `You are a professional developer. Translate all user-facing UI text in the following code file to Simplified Chinese (zh-CN).
Rules:
1. DO NOT translate variable names, function names, class names, or IDs.
2. ONLY translate string literals that are likely user-facing (e.g. valid buttons, labels, titles, error messages).
3. Do NOT translate comments unless they are documentation comments.
4. Preserve the original code structure and indentation EXACTLY.
5. Return ONLY the translated code content. Do NOT wrap it in Markdown code blocks (e.g. no \`\`\`html).
6. File Name: ${filename}

Code Content:
${content}`;

        try {
            this.stats.apiCalls++;
            let result = content;

            if (protocol === 'openai') {
                let url = baseUrl.endsWith('/') ? baseUrl + 'chat/completions' : baseUrl + '/chat/completions';

                const response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${apiKey}`
                    },
                    body: JSON.stringify({
                        model: model,
                        messages: [{
                            role: 'user',
                            content: prompt
                        }],
                        max_tokens: 4096
                    })
                });

                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const data = await response.json();
                result = data.choices[0].message.content;
            } else if (protocol === 'anthropic') {
                let url = baseUrl;
                if (!url.endsWith('/v1/messages') && !url.endsWith('/messages')) {
                    url = url.endsWith('/') ? url + 'v1/messages' : url + '/v1/messages';
                }

                const response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'x-api-key': apiKey,
                        'anthropic-version': '2023-06-01'
                    },
                    body: JSON.stringify({
                        model: model,
                        messages: [{
                            role: 'user',
                            content: prompt
                        }],
                        max_tokens: 4096
                    })
                });

                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const data = await response.json();
                result = data.content[0].text;
            } else if (protocol === 'gemini') {
                let base = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
                const url = `${base}/v1beta/models/${model}:generateContent?key=${apiKey}`;

                const response = await fetch(url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        contents: [{
                            parts: [{
                                text: prompt
                            }]
                        }]
                    })
                });

                if (!response.ok) throw new Error(`HTTP ${response.status}`);
                const data = await response.json();

                if (data.candidates && data.candidates.length > 0) {
                    result = data.candidates[0].content.parts[0].text;
                }
            }

            return this.stripMarkdown(result);

        } catch (e) {
            console.error('Full File AI Error:', e);
            return content; // 失败返回原内容
        }
    }

    stripMarkdown(text) {
        if (!text) return text;
        // 移除 Markdown 代码块标记（更安全的正则）
        // 移除开头的 ```language
        text = text.replace(/^```[\w]*\s+/, '');
        // 移除结尾的 ```
        text = text.replace(/```$/, '');
        return text;
    }
}

// 导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = Translator;
}