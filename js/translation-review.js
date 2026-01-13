// 翻译审核管理器
class TranslationReviewManager {
    constructor() {
        this.translationPairs = []; // 存储所有翻译对
        this.editedPairs = new Map(); // 存储用户编辑的翻译
        this.currentFilter = 'all'; // all, translated, untranslated, edited

        // 加载忽略列表
        this.ignoredTerms = new Set();
        this.loadIgnoredTerms();
    }

    loadIgnoredTerms() {
        try {
            const stored = localStorage.getItem('ignored_terms');
            if (stored) {
                this.ignoredTerms = new Set(JSON.parse(stored));
            }
        } catch (e) {
            console.error('加载忽略列表失败:', e);
        }
    }

    saveIgnoredTerms() {
        try {
            localStorage.setItem('ignored_terms', JSON.stringify(Array.from(this.ignoredTerms)));
        } catch (e) {
            console.error('保存忽略列表失败:', e);
        }
    }

    // 清空所有数据
    clear() {
        this.translationPairs = [];
        this.editedPairs.clear();
    }

    // 添加翻译对
    addPair(source, target, context = '', autoApplied = false) {
        const existing = this.translationPairs.find(p => p.source === source);
        if (!existing) {
            this.translationPairs.push({
                id: Date.now() + Math.random(),
                source: source,
                target: target || '',
                originalTarget: target || '',
                context: context,
                edited: false,
                skipped: this.ignoredTerms.has(source), // 检查是否在忽略列表中
                autoApplied: autoApplied,
                timestamp: Date.now()
            });
        }
    }

    // 批量添加翻译对
    addPairs(pairs) {
        pairs.forEach(pair => {
            this.addPair(pair.source, pair.target, pair.context);
        });
    }

    // 更新翻译
    updateTranslation(id, newTarget) {
        const pair = this.translationPairs.find(p => p.id === id);
        if (pair) {
            pair.target = newTarget;
            pair.edited = newTarget !== pair.originalTarget;
            pair.skipped = false; // 更新翻译时清除跳过标记
            pair.autoApplied = false; // 新增：手动编辑后清除自动推荐标记
            this.editedPairs.set(pair.source, newTarget);
        }
    }

    // 跳过翻译（标记为不翻译）
    skipTranslation(id) {
        const pair = this.translationPairs.find(p => p.id === id);
        if (pair) {
            pair.skipped = true;
            pair.target = ''; // 清空翻译
            pair.edited = false;
            pair.autoApplied = false;

            // 添加到忽略列表
            this.ignoredTerms.add(pair.source);
            this.saveIgnoredTerms();
        }
    }

    // 恢复翻译
    unskipTranslation(id) {
        const pair = this.translationPairs.find(p => p.id === id);
        if (pair) {
            pair.skipped = false;
            if (pair.originalTarget && !pair.target) {
                pair.target = pair.originalTarget;
            }

            // 从忽略列表移除
            this.ignoredTerms.delete(pair.source);
            this.saveIgnoredTerms();
        }
    }

    // 获取过滤后的翻译对
    getFilteredPairs() {
        switch (this.currentFilter) {
            case 'translated':
                return this.translationPairs.filter(p => p.target && p.target.trim() !== '');
            case 'untranslated':
                return this.translationPairs.filter(p => !p.target || p.target.trim() === '');
            case 'edited':
                return this.translationPairs.filter(p => p.edited);
            default:
                return this.translationPairs;
        }
    }

    // 搜索翻译对
    searchPairs(query) {
        if (!query) return this.translationPairs;
        const lowerQuery = query.toLowerCase();
        return this.translationPairs.filter(p =>
            p.source.toLowerCase().includes(lowerQuery) ||
            (p.target && p.target.toLowerCase().includes(lowerQuery))
        );
    }

    // 获取统计信息
    getStats() {
        const total = this.translationPairs.length;
        const translated = this.translationPairs.filter(p => p.target && p.target.trim() !== '').length;
        const untranslated = total - translated;
        const edited = this.translationPairs.filter(p => p.edited).length;

        return {
            total,
            translated,
            untranslated,
            edited
        };
    }

    // 导出为CSV
    exportToCSV() {
        const headers = ['原文', '译文', '上下文', '状态'];
        const rows = this.translationPairs.map(p => [
            p.source,
            p.target || '',
            p.context || '',
            p.edited ? '已编辑' : (p.target ? '已翻译' : '未翻译')
        ]);

        const csvContent = [
            headers.join(','),
            ...rows.map(row => row.map(cell => `"${cell.replace(/"/g, '""')}"`).join(','))
        ].join('\n');

        // 添加UTF-8 BOM以支持中文
        const BOM = '\uFEFF';
        return BOM + csvContent;
    }

    // 导出为JSON
    exportToJSON() {
        return JSON.stringify(this.translationPairs, null, 2);
    }

    // 导出为TXT（制表符分隔）
    exportToTXT() {
        const headers = '原文\t译文\t上下文\t状态';
        const rows = this.translationPairs.map(p =>
            `${p.source}\t${p.target || ''}\t${p.context || ''}\t${p.edited ? '已编辑' : (p.target ? '已翻译' : '未翻译')}`
        );

        return [headers, ...rows].join('\n');
    }

    // 下载文件
    downloadFile(content, filename, type = 'text/plain') {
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

    // 导出翻译对照表
    export (format = 'csv') {
        const timestamp = new Date().toISOString().split('T')[0];
        const filename = `translation_pairs_${timestamp}`;

        switch (format) {
            case 'csv':
                this.downloadFile(this.exportToCSV(), `${filename}.csv`, 'text/csv');
                break;
            case 'json':
                this.downloadFile(this.exportToJSON(), `${filename}.json`, 'application/json');
                break;
            case 'txt':
                this.downloadFile(this.exportToTXT(), `${filename}.txt`, 'text/plain');
                break;
        }
    }

    // 清空所有翻译对
    clear() {
        this.translationPairs = [];
        this.editedPairs.clear();
    }

    // 应用编辑后的翻译
    getEditedTranslations() {
        return Object.fromEntries(this.editedPairs);
    }
}

// 导出
if (typeof module !== 'undefined' && module.exports) {
    module.exports = TranslationReviewManager;
}