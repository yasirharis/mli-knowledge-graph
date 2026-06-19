// src/repomap.js
// Core RepoMap engine

import { CodeParser } from './parser.js';
import { CodeAnalyzer } from './analyzer.js';

export class RepoMap {
    constructor() {
        this.parser = new CodeParser();
        this.analyzer = new CodeAnalyzer();
        this.files = {};
        this.fileTree = {};
        this.symbols = {};
        this.calls = [];
        this.stats = {
            totalFiles: 0,
            totalSymbols: 0,
            totalLines: 0,
            languages: {}
        };
        this.isLoaded = false;
        this.loadTime = null;
        this.fileCount = 0;
    }

    async loadFiles(fileList, onProgress) {
        const files = {};
        const fileTree = {};
        let totalLines = 0;
        const languages = {};
        const symbols = {};
        const allCalls = [];
        let processed = 0;
        const total = fileList.length;

        for (const file of fileList) {
            // Skip non-code files
            const ext = file.name.split('.').pop().toLowerCase();
            if (!this._isCodeFile(ext)) {
                continue;
            }

            try {
                const content = await file.text();
                const path = file.webkitRelativePath || file.name;
                
                files[path] = content;
                totalLines += content.split('\n').length;

                // Extract symbols and calls
                const result = this.parser.extractSymbols(content, ext);
                
                if (result.symbols && result.symbols.length > 0) {
                    symbols[path] = result.symbols;
                }
                
                if (result.calls && result.calls.length > 0) {
                    for (const call of result.calls) {
                        allCalls.push({
                            ...call,
                            file: path
                        });
                    }
                }

                // Track languages
                const lang = this._getLanguage(ext);
                if (lang) {
                    languages[lang] = (languages[lang] || 0) + 1;
                }

                // Build file tree
                this._addToFileTree(fileTree, path);

                processed++;
                if (onProgress) {
                    onProgress((processed / total) * 100);
                }
            } catch (e) {
                console.warn(`Error processing ${file.name}:`, e);
            }
        }

        this.files = files;
        this.fileTree = fileTree;
        this.symbols = symbols;
        this.calls = allCalls;
        this.stats = {
            totalFiles: Object.keys(files).length,
            totalSymbols: Object.values(symbols).reduce((sum, s) => sum + s.length, 0),
            totalLines: totalLines,
            languages: languages
        };
        this.isLoaded = true;
        this.loadTime = new Date();
        this.fileCount = Object.keys(files).length;

        // Analyze dependencies with call graph
        this.analyzer.analyzeDependencies(symbols, allCalls);

        return this.stats;
    }

    _isCodeFile(ext) {
        const codeExts = new Set([
            'py', 'js', 'ts', 'jsx', 'tsx', 'java', 'cpp', 'c', 
            'go', 'rs', 'rb', 'php', 'h', 'hpp', 'cs', 'swift', 
            'kt', 'scala', 'groovy', 'lua', 'r', 'sh', 'bash'
        ]);
        return codeExts.has(ext);
    }

    _getLanguage(ext) {
        const mapping = {
            'py': 'Python',
            'js': 'JavaScript',
            'ts': 'TypeScript',
            'jsx': 'React',
            'tsx': 'React',
            'java': 'Java',
            'cpp': 'C++',
            'c': 'C',
            'h': 'C/C++',
            'hpp': 'C++',
            'go': 'Go',
            'rs': 'Rust',
            'rb': 'Ruby',
            'php': 'PHP',
            'cs': 'C#',
            'swift': 'Swift',
            'kt': 'Kotlin',
            'scala': 'Scala',
            'groovy': 'Groovy',
            'lua': 'Lua',
            'r': 'R',
            'sh': 'Shell',
            'bash': 'Bash'
        };
        return mapping[ext] || null;
    }

    _addToFileTree(tree, path) {
        const parts = path.split('/');
        let current = tree;
        for (const part of parts) {
            if (!current[part]) {
                current[part] = {};
            }
            current = current[part];
        }
        return tree;
    }

    getOverview() {
        return {
            totalFiles: this.stats.totalFiles,
            totalSymbols: this.stats.totalSymbols,
            totalLines: this.stats.totalLines,
            languages: this.stats.languages,
            fileTree: this.fileTree,
            totalCalls: this.calls.length,
            loadTime: this.loadTime,
            fileCount: this.fileCount
        };
    }

    query(searchTerm, type = 'symbol') {
        const results = [];
        const term = searchTerm.toLowerCase();
        
        if (type === 'symbol') {
            for (const [filePath, symbols] of Object.entries(this.symbols)) {
                for (const symbol of symbols) {
                    if (symbol.name.toLowerCase().includes(term)) {
                        results.push({
                            file: filePath,
                            name: symbol.name,
                            type: symbol.type,
                            line: symbol.line,
                            args: symbol.args || symbol.params || [],
                            match: 'symbol',
                            score: this._calculateScore(symbol.name, term)
                        });
                    }
                }
            }
            results.sort((a, b) => b.score - a.score);
            
        } else if (type === 'file') {
            for (const filePath of Object.keys(this.files)) {
                if (filePath.toLowerCase().includes(term)) {
                    results.push({
                        file: filePath,
                        match: 'file',
                        score: 1.0
                    });
                }
            }
            
        } else if (type === 'content') {
            for (const [filePath, content] of Object.entries(this.files)) {
                if (content.toLowerCase().includes(term)) {
                    const lines = content.split('\n');
                    const matches = [];
                    for (let i = 0; i < lines.length; i++) {
                        if (lines[i].toLowerCase().includes(term)) {
                            matches.push({ 
                                line: i + 1, 
                                text: lines[i].trim(),
                                preview: this._getContext(lines, i, 2)
                            });
                        }
                    }
                    if (matches.length > 0) {
                        results.push({
                            file: filePath,
                            matches: matches.slice(0, 5),
                            match: 'content',
                            score: matches.length
                        });
                    }
                }
            }
            results.sort((a, b) => b.score - a.score);
        }
        
        return results;
    }

    _calculateScore(name, term) {
        const lower = name.toLowerCase();
        if (lower === term) return 100;
        if (lower.startsWith(term)) return 90;
        if (lower.includes(term)) return 80;
        return 50;
    }

    _getContext(lines, index, contextSize) {
        const start = Math.max(0, index - contextSize);
        const end = Math.min(lines.length, index + contextSize + 1);
        return lines.slice(start, end);
    }

    findCallChain(functionName, depth = 3) {
        return this.analyzer.findCallChain(functionName, depth);
    }

    getFunctionInfo(functionName) {
        return this.analyzer.getFunctionInfo(functionName);
    }

    getAllFunctions() {
        return this.analyzer.getAllFunctions();
    }

    getAnalyzerStats() {
        return this.analyzer.getStats();
    }

    findDependencies(functionName) {
        return this.analyzer.findDependencies(functionName);
    }

    findImpactAnalysis(functionName) {
        return this.analyzer.findImpactAnalysis(functionName);
    }

    getDiagnostics() {
        const issues = [];
        const warnings = [];

        if (!this.isLoaded) {
            issues.push('No repository loaded');
            return { status: 'error', issues, warnings };
        }

        if (this.stats.totalFiles === 0) {
            issues.push('No files found in repository');
        }

        if (this.stats.totalSymbols === 0) {
            warnings.push('No symbols found - code may not be parsable');
        }

        if (this.calls.length === 0 && this.stats.totalSymbols > 0) {
            warnings.push('No function calls detected - call chain analysis may be limited');
        }

        // Check for large files
        for (const [path, content] of Object.entries(this.files)) {
            if (content.length > 1024 * 1024) {
                warnings.push(`Large file: ${path} (${(content.length / 1024).toFixed(0)}KB)`);
            }
        }

        // Check for files without symbols
        let filesWithoutSymbols = 0;
        for (const [path] of Object.entries(this.files)) {
            if (!this.symbols[path] || this.symbols[path].length === 0) {
                filesWithoutSymbols++;
            }
        }
        if (filesWithoutSymbols > 0 && filesWithoutSymbols < this.stats.totalFiles) {
            warnings.push(`${filesWithoutSymbols} files have no detectable symbols`);
        }

        const status = issues.length > 0 ? 'error' : warnings.length > 0 ? 'warning' : 'healthy';
        return { status, issues, warnings };
    }
}