/**
 * 词典加载器 - 支持多词典源和优先级管理
 * 功能：
 * 1. 加载和管理多个词典（内置/文件/URL/自定义）
 * 2. 优先级管理和智能合并
 * 3. 词典启用/禁用
 * 4. 导入/导出功能
 * 5. LocalStorage持久化
 */

class DictionaryLoader {
    constructor() {
        this.dictionaries = [];
        this.storageKey = 'frontend_localizer_dictionaries';
        this.init();
    }

    /**
     * 初始化 - 从LocalStorage加载已保存的词典
     */
    init() {
        try {
            const saved = localStorage.getItem(this.storageKey);
            if (saved) {
                this.dictionaries = JSON.parse(saved);
                console.log(`已加载 ${this.dictionaries.length} 个词典`);
            } else {
                // 首次使用，加载内置词典
                this.loadBuiltinDictionary();
            }
        } catch (error) {
            console.error('加载词典失败:', error);
            this.loadBuiltinDictionary();
        }
    }

    /**
     * 加载内置词典
     */
    loadBuiltinDictionary() {
        if (typeof TRANSLATION_DICTIONARY === 'undefined') {
            console.warn('内置词典未找到');
            return null;
        }

        const builtinDict = {
            id: 'builtin-' + Date.now(),
            name: '内置词典',
            description: '系统内置的常用UI词汇翻译',
            priority: 999, // 内置词典优先级最低
            enabled: true,
            source: 'builtin',
            entries: Object.keys(TRANSLATION_DICTIONARY).length,
            data: TRANSLATION_DICTIONARY,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        // 检查是否已存在内置词典
        const existingBuiltin = this.dictionaries.find(d => d.source === 'builtin');
        if (!existingBuiltin) {
            this.dictionaries.push(builtinDict);
            this.save();
            console.log('内置词典已加载');
        }

        return builtinDict;
    }

    /**
     * 添加新词典
     * @param {string} name - 词典名称
     * @param {object} data - 词典数据 {source: target}
     * @param {object} options - 可选配置 {description, priority, source}
     */
    addDictionary(name, data, options = {}) {
        const dictionary = {
            id: 'dict-' + Date.now() + '-' + Math.random().toString(36).substr(2, 9),
            name: name,
            description: options.description || '',
            priority: options.priority !== undefined ? options.priority : this.getNextPriority(),
            enabled: options.enabled !== undefined ? options.enabled : true,
            source: options.source || 'custom',
            entries: Object.keys(data).length,
            data: data,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };

        this.dictionaries.push(dictionary);
        this.save();
        console.log(`词典 "${name}" 已添加，包含 ${dictionary.entries} 个词条`);
        return dictionary;
    }

    /**
     * 从JSON文件加载词典
     * @param {File} file - 文件对象
     * @returns {Promise<object>} 词典对象
     */
    async loadFromFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();

            reader.onload = (e) => {
                try {
                    const jsonData = JSON.parse(e.target.result);
                    const dictionary = this.importDictionary(jsonData);
                    resolve(dictionary);
                } catch (error) {
                    reject(new Error('JSON解析失败: ' + error.message));
                }
            };

            reader.onerror = () => reject(new Error('文件读取失败'));
            reader.readAsText(file);
        });
    }

    /**
     * 从URL加载词典
     * @param {string} url - 词典JSON的URL
     * @returns {Promise<object>} 词典对象
     */
    async loadFromURL(url) {
        try {
            const response = await fetch(url);
            if (!response.ok) {
                throw new Error(`HTTP错误: ${response.status}`);
            }
            const jsonData = await response.json();
            const dictionary = this.importDictionary(jsonData);
            dictionary.source = 'url';
            dictionary.url = url;
            this.save();
            return dictionary;
        } catch (error) {
            throw new Error('从URL加载失败: ' + error.message);
        }
    }

    /**
     * 删除词典
     * @param {string} id - 词典ID
     */
    removeDictionary(id) {
        const index = this.dictionaries.findIndex(d => d.id === id);
        if (index !== -1) {
            const removed = this.dictionaries.splice(index, 1)[0];
            this.save();
            console.log(`词典 "${removed.name}" 已删除`);
            return true;
        }
        return false;
    }

    /**
     * 启用/禁用词典
     * @param {string} id - 词典ID
     * @param {boolean} enabled - 是否启用
     */
    toggleDictionary(id, enabled) {
        const dict = this.dictionaries.find(d => d.id === id);
        if (dict) {
            dict.enabled = enabled;
            dict.updatedAt = new Date().toISOString();
            this.save();
            console.log(`词典 "${dict.name}" 已${enabled ? '启用' : '禁用'}`);
            return true;
        }
        return false;
    }

    /**
     * 更新词典优先级
     * @param {string} id - 词典ID
     * @param {number} priority - 新优先级
     */
    updatePriority(id, priority) {
        const dict = this.dictionaries.find(d => d.id === id);
        if (dict) {
            dict.priority = priority;
            dict.updatedAt = new Date().toISOString();
            this.save();
            return true;
        }
        return false;
    }

    /**
     * 批量重排序词典
     * @param {Array<string>} idArray - 按新顺序排列的ID数组
     */
    reorderDictionaries(idArray) {
        const newOrder = [];
        idArray.forEach((id, index) => {
            const dict = this.dictionaries.find(d => d.id === id);
            if (dict) {
                dict.priority = index;
                dict.updatedAt = new Date().toISOString();
                newOrder.push(dict);
            }
        });

        // 添加未在idArray中的词典
        this.dictionaries.forEach(dict => {
            if (!idArray.includes(dict.id)) {
                newOrder.push(dict);
            }
        });

        this.dictionaries = newOrder;
        this.save();
    }

    /**
     * 翻译文本 - 根据优先级查找
     * @param {string} text - 源文本
     * @returns {string|null} 翻译结果，未找到返回null
     */
    translate(text) {
        // 获取已启用的词典并按优先级排序
        const enabledDicts = this.dictionaries
            .filter(d => d.enabled)
            .sort((a, b) => a.priority - b.priority);

        // 按优先级查找翻译
        for (const dict of enabledDicts) {
            if (dict.data && dict.data[text]) {
                return dict.data[text];
            }
        }

        return null;
    }

    /**
     * 获取所有词典列表
     * @returns {Array} 词典数组
     */
    getAllDictionaries() {
        return [...this.dictionaries].sort((a, b) => a.priority - b.priority);
    }

    /**
     * 获取单个词典
     * @param {string} id - 词典ID
     * @returns {object|null} 词典对象
     */
    getDictionary(id) {
        return this.dictionaries.find(d => d.id === id) || null;
    }

    /**
     * 导出词典为JSON
     * @param {string} id - 词典ID
     * @returns {string} JSON字符串
     */
    exportDictionary(id) {
        const dict = this.getDictionary(id);
        if (!dict) {
            throw new Error('词典不存在');
        }

        const exportData = {
            name: dict.name,
            description: dict.description,
            version: '1.0.0',
            author: 'Frontend Localizer',
            exportedAt: new Date().toISOString(),
            entries: dict.data
        };

        return JSON.stringify(exportData, null, 2);
    }

    /**
     * 导入词典
     * @param {object} jsonData - 词典JSON数据
     * @returns {object} 导入的词典对象
     */
    importDictionary(jsonData) {
        // 验证数据格式
        if (!jsonData.entries || typeof jsonData.entries !== 'object') {
            throw new Error('无效的词典格式：缺少entries字段');
        }

        const dictionary = this.addDictionary(
            jsonData.name || '导入的词典',
            jsonData.entries, {
                description: jsonData.description || '',
                source: 'imported'
            }
        );

        return dictionary;
    }

    /**
     * 获取统计信息
     * @returns {object} 统计数据
     */
    getStats() {
        const enabled = this.dictionaries.filter(d => d.enabled);
        const totalEntries = enabled.reduce((sum, d) => sum + d.entries, 0);

        return {
            totalDictionaries: this.dictionaries.length,
            enabledDictionaries: enabled.length,
            totalEntries: totalEntries,
            sources: {
                builtin: this.dictionaries.filter(d => d.source === 'builtin').length,
                custom: this.dictionaries.filter(d => d.source === 'custom').length,
                imported: this.dictionaries.filter(d => d.source === 'imported').length,
                url: this.dictionaries.filter(d => d.source === 'url').length
            }
        };
    }

    /**
     * 获取下一个可用的优先级
     * @returns {number} 优先级数字
     */
    getNextPriority() {
        if (this.dictionaries.length === 0) return 0;
        const maxPriority = Math.max(...this.dictionaries.map(d => d.priority));
        return maxPriority + 1;
    }

    /**
     * 保存到LocalStorage
     */
    save() {
        try {
            localStorage.setItem(this.storageKey, JSON.stringify(this.dictionaries));
        } catch (error) {
            console.error('保存词典失败:', error);
        }
    }

    /**
     * 清空所有词典
     */
    clearAll() {
        this.dictionaries = [];
        this.save();
        console.log('所有词典已清空');
    }

    /**
     * 重置为默认状态（仅保留内置词典）
     */
    reset() {
        this.clearAll();
        this.loadBuiltinDictionary();
        console.log('已重置为默认状态');
    }
}