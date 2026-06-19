// src/utils.js
// Utility functions

export function formatUptime(seconds) {
    const d = Math.floor(seconds / 86400);
    const h = Math.floor((seconds % 86400) / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = Math.floor(seconds % 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${s}s`;
    return `${s}s`;
}

export function formatFileSize(bytes) {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(1) + ' GB';
}

export function truncateString(str, maxLength = 50) {
    if (str.length <= maxLength) return str;
    return str.slice(0, maxLength) + '...';
}

export function debounce(func, wait) {
    let timeout;
    return function executedFunction(...args) {
        const later = () => {
            clearTimeout(timeout);
            func(...args);
        };
        clearTimeout(timeout);
        timeout = setTimeout(later, wait);
    };
}

export function throttle(func, limit) {
    let inThrottle;
    return function(...args) {
        if (!inThrottle) {
            func.apply(this, args);
            inThrottle = true;
            setTimeout(() => inThrottle = false, limit);
        }
    };
}

export function groupBy(arr, key) {
    return arr.reduce((acc, item) => {
        const group = item[key];
        if (!acc[group]) acc[group] = [];
        acc[group].push(item);
        return acc;
    }, {});
}

export function sortBy(arr, key, asc = true) {
    return [...arr].sort((a, b) => {
        const valA = typeof a[key] === 'string' ? a[key].toLowerCase() : a[key];
        const valB = typeof b[key] === 'string' ? b[key].toLowerCase() : b[key];
        if (valA < valB) return asc ? -1 : 1;
        if (valA > valB) return asc ? 1 : -1;
        return 0;
    });
}

export function highlightMatch(text, query) {
    const regex = new RegExp(`(${query})`, 'gi');
    return text.replace(regex, '<mark style="background:#d29922;color:#0d1117;padding:0 2px;">$1</mark>');
}

export function getFileExtension(filename) {
    return filename.split('.').pop().toLowerCase();
}

export function getLanguageFromExtension(ext) {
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
        'swift': 'Swift'
    };
    return mapping[ext] || 'Unknown';
}

export function isCodeFile(filename) {
    const codeExts = new Set([
        'py', 'js', 'ts', 'jsx', 'tsx', 'java', 'cpp', 'c', 
        'go', 'rs', 'rb', 'php', 'h', 'hpp', 'cs', 'swift'
    ]);
    return codeExts.has(getFileExtension(filename));
}