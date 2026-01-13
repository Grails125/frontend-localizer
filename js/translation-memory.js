// 翻译记忆管理器
class TranslationMemory {
    constructor() {
        this.storageKey = 'translation-memory';
        this.version = '1.0';
        this.memories = this.load();
    }

    // 加载记忆库
    load() {
        try {
            const data = localStorage.getItem(this.storageKey);
            if (!data) return [];

            const parsed = JSON.parse(data);
            return parsed.memories || [];
        } catch (error) {
            console.error('加载翻译记忆失败:', error);
            return [];
        }
    }

    // 保存到存储
    persist() {
        try {
            const data = {
                version: this.version,
                memories: this.memories,
                lastUpdated: Date.now()
            };
            localStorage.setItem(this.storageKey, JSON.stringify(data));
            return true;
        } catch (error) {
            console.error('保存翻译记忆失败:', error);
            return false;
        }
    }

    // 保存翻译对
    save(source, target, context = '', fileType = '') {
        if (!source || !target) return null;

        // 检查是否已存在
        const existing = this.memories.find(m =>
            m.source === source && m.target === target
        );

        if (existing) {
            // 更新频率和最后使用时间
            existing.frequency++;
            existing.lastUsed = Date.now();
            this.persist();
            return existing;
        }

        // 创建新记忆
        const memory = {
            id: this.generateId(),
            source: source,
            target: target,
            context: context,
            fileType: fileType,
            timestamp: Date.now(),
            frequency: 1,
            lastUsed: Date.now()
        };

        this.memories.push(memory);
        this.persist();
        return memory;
    }

    // 查找精确匹配
    find(source) {
        return this.memories.filter(m => m.source === source);
    }

    // 获取建议（按频率排序）
    getSuggestions(source, limit = 3) {
        const matches = this.find(source);

        // 按频率降序，然后按最后使用时间降序
        matches.sort((a, b) => {
            if (b.frequency !== a.frequency) {
                return b.frequency - a.frequency;
            }
            return b.lastUsed - a.lastUsed;
        });

        return matches.slice(0, limit);
    }

    // 更新使用频率
    updateFrequency(id) {
        const memory = this.memories.find(m => m.id === id);
        if (memory) {
            memory.frequency++;
            memory.lastUsed = Date.now();
            this.persist();
            return true;
        }
        return false;
    }

    // 获取所有记忆
    getAll() {
        return [...this.memories];
    }

    // 搜索记忆
    search(query) {
        if (!query) return this.getAll();

        const lowerQuery = query.toLowerCase();
        return this.memories.filter(m =>
            m.source.toLowerCase().includes(lowerQuery) ||
            m.target.toLowerCase().includes(lowerQuery)
        );
    }

    // 删除记忆
    delete(id) {
        const index = this.memories.findIndex(m => m.id === id);
        if (index !== -1) {
            this.memories.splice(index, 1);
            this.persist();
            return true;
        }
        return false;
    }

    // 更新记忆
    update(id, updates) {
        const memory = this.memories.find(m => m.id === id);
        if (memory) {
            Object.assign(memory, updates);
            this.persist();
            return true;
        }
        return false;
    }

    // 清空所有记忆
    clear() {
        this.memories = [];
        this.persist();
        return true;
    }

    // 导出记忆库
    export () {
        return {
            version: this.version,
            exportTime: Date.now(),
            count: this.memories.length,
            memories: this.memories
        };
    }

    // 导入记忆库
    import(data) {
        try {
            if (!data || !data.memories) {
                throw new Error('无效的导入数据');
            }

            // 合并记忆，避免重复
            for (const memory of data.memories) {
                const existing = this.memories.find(m =>
                    m.source === memory.source && m.target === memory.target
                );

                if (existing) {
                    // 更新频率
                    existing.frequency += memory.frequency || 1;
                    existing.lastUsed = Math.max(existing.lastUsed, memory.lastUsed || 0);
                } else {
                    // 添加新记忆
                    this.memories.push({
                        ...memory,
                        id: this.generateId()
                    });
                }
            }

            this.persist();
            return true;
        } catch (error) {
            console.error('导入翻译记忆失败:', error);
            return false;
        }
    }

    // 获取统计信息
    getStats() {
        const total = this.memories.length;
        const totalFrequency = this.memories.reduce((sum, m) => sum + m.frequency, 0);
        const avgFrequency = total > 0 ? (totalFrequency / total).toFixed(1) : 0;

        // 最常用的翻译
        const topUsed = [...this.memories]
            .sort((a, b) => b.frequency - a.frequency)
            .slice(0, 5);

        // 最近使用的翻译
        const recentUsed = [...this.memories]
            .sort((a, b) => b.lastUsed - a.lastUsed)
            .slice(0, 5);

        return {
            total,
            totalFrequency,
            avgFrequency,
            topUsed,
            recentUsed
        };
    }

    // 生成唯一ID
    generateId() {
        return Date.now().toString(36) + Math.random().toString(36).substr(2);
    }

    // 格式化时间
    formatTime(timestamp) {
        const now = Date.now();
        const diff = now - timestamp;

        const minute = 60 * 1000;
        const hour = 60 * minute;
        const day = 24 * hour;
        const week = 7 * day;
        const month = 30 * day;

        if (diff < minute) return '刚刚';
        if (diff < hour) return Math.floor(diff / minute) + '分钟前';
        if (diff < day) return Math.floor(diff / hour) + '小时前';
        if (diff < week) return Math.floor(diff / day) + '天前';
        if (diff < month) return Math.floor(diff / week) + '周前';
        return Math.floor(diff / month) + '月前';
    }

    // 下载文件
    downloadFile(content, filename, type = 'application/json') {
        const blob = new Blob([content], {
            type: type + ';charset=utf-8;'
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }

    // 导出为JSON文件
    exportToFile() {
        const data = this.export();
        const json = JSON.stringify(data, null, 2);
        const timestamp = new Date().toISOString().split('T')[0];
        this.downloadFile(json, `translation-memory_${timestamp}.json`);
    }

    // 从文件导入
    importFromFile(file) {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const data = JSON.parse(e.target.result);
                    const success = this.import(data);
                    resolve(success);
                } catch (error) {
                    reject(error);
                }
            };
            reader.onerror = reject;
            reader.readAsText(file);
        });
    }
}

// 导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = TranslationMemory;
}