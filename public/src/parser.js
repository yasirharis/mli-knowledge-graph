// src/parser.js
// Enhanced code parser with call chain detection

export class CodeParser {
    extractSymbols(content, language) {
        const ext = language.toLowerCase();
        let result;
        
        switch(ext) {
            case 'py': result = this.parsePython(content); break;
            case 'js':
            case 'ts':
            case 'jsx':
            case 'tsx': result = this.parseJavaScript(content); break;
            case 'java': result = this.parseJava(content); break;
            case 'cpp':
            case 'c':
            case 'h':
            case 'hpp': result = this.parseCpp(content); break;
            case 'go': result = this.parseGo(content); break;
            case 'rs': result = this.parseRust(content); break;
            case 'rb': result = this.parseRuby(content); break;
            case 'php': result = this.parsePhp(content); break;
            default: result = this.parseGeneric(content);
        }
        
        // Ensure consistent return format
        if (Array.isArray(result)) {
            return { symbols: result, calls: [] };
        }
        return result || { symbols: [], calls: [] };
    }

    // ==================== PYTHON ====================
    parsePython(content) {
        const symbols = [];
        const calls = [];
        const lines = content.split('\n');
        let inClass = false;
        let className = '';
        let inMethod = false;
        let currentMethod = '';
        let methodBody = [];
        let indentLevel = 0;

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const trimmed = line.trim();
            const currentIndent = line.match(/^\s*/)[0].length;
            
            // Class detection
            const classMatch = trimmed.match(/^class\s+(\w+)(?:\([^)]*\))?:/);
            if (classMatch) {
                className = classMatch[1];
                inClass = true;
                symbols.push({ type: 'class', name: className, line: i + 1 });
                indentLevel = currentIndent;
                continue;
            }

            // Function/method detection
            const funcMatch = trimmed.match(/^(?:async\s+)?def\s+(\w+)\s*\(([^)]*)\):/);
            if (funcMatch) {
                const name = funcMatch[1];
                const fullName = inClass ? `${className}.${name}` : name;
                const type = inClass ? 'method' : 'function';
                
                symbols.push({
                    type: type,
                    name: fullName,
                    line: i + 1,
                    args: funcMatch[2] ? funcMatch[2].split(',').map(a => a.trim()) : []
                });

                // Collect method body for call detection
                currentMethod = fullName;
                inMethod = true;
                methodBody = [];
                const bodyIndent = currentIndent + 4;
                
                for (let j = i + 1; j < lines.length; j++) {
                    const nextLine = lines[j];
                    const nextIndent = nextLine.match(/^\s*/)[0].length;
                    if (nextLine.trim() && nextIndent <= currentIndent) break;
                    if (nextIndent >= bodyIndent || nextLine.trim() === '') {
                        methodBody.push(nextLine);
                    }
                }
                
                // Extract calls from method body
                const foundCalls = this.findCallsInPython(methodBody.join('\n'));
                for (const call of foundCalls) {
                    calls.push({
                        from: fullName,
                        to: call,
                        file: '',
                        line: i + 1
                    });
                }
                
                inMethod = false;
                continue;
            }

            // End of class detection
            if (inClass && trimmed === '' && i + 1 < lines.length) {
                const nextIndent = lines[i + 1].match(/^\s*/)[0].length;
                if (nextIndent <= indentLevel) {
                    inClass = false;
                    className = '';
                }
            }
        }
        
        return { symbols, calls };
    }

    findCallsInPython(body) {
        const calls = new Set();
        const lines = body.split('\n');
        const keywords = new Set(['if', 'for', 'while', 'with', 'try', 'except', 'return', 
            'print', 'len', 'range', 'open', 'class', 'def', 'import', 'from', 'in', 
            'is', 'not', 'and', 'or', 'self', 'cls', 'super']);
        
        for (const line of lines) {
            // Match function calls: function() or object.method()
            const matches = line.matchAll(/\b(\w+)\s*\(/g);
            for (const match of matches) {
                const callName = match[1];
                if (!keywords.has(callName) && !callName.startsWith('_')) {
                    calls.add(callName);
                }
            }
        }
        return Array.from(calls);
    }

    // ==================== JAVA (Enhanced) ====================
    parseJava(content) {
        const symbols = [];
        const calls = [];
        const lines = content.split('\n');
        let inClass = false;
        let className = '';
        let inMethod = false;
        let currentMethod = '';
        let methodBody = [];
        let braceDepth = 0;

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const trimmed = line.trim();
            
            // Class detection
            const classMatch = trimmed.match(/(?:public|private|protected)?\s*(?:static)?\s*class\s+(\w+)/);
            if (classMatch) {
                className = classMatch[1];
                inClass = true;
                symbols.push({ type: 'class', name: className, line: i + 1 });
                continue;
            }

            // Interface detection
            const interfaceMatch = trimmed.match(/interface\s+(\w+)/);
            if (interfaceMatch) {
                symbols.push({ type: 'interface', name: interfaceMatch[1], line: i + 1 });
                continue;
            }

            // Enum detection
            const enumMatch = trimmed.match(/enum\s+(\w+)/);
            if (enumMatch) {
                symbols.push({ type: 'enum', name: enumMatch[1], line: i + 1 });
                continue;
            }

            // Method detection with body
            const methodMatch = trimmed.match(/(?:public|private|protected)?\s*(?:static)?\s*[\w<>\[\]]+\s+(\w+)\s*\(([^)]*)\)\s*\{/);
            if (methodMatch && inClass && !trimmed.includes('class') && !trimmed.includes('interface')) {
                const fullName = `${className}.${methodMatch[1]}`;
                currentMethod = fullName;
                inMethod = true;
                methodBody = [];
                braceDepth = 1;
                
                symbols.push({
                    type: 'method',
                    name: fullName,
                    line: i + 1,
                    params: methodMatch[2] ? methodMatch[2].split(',').map(p => p.trim()) : []
                });

                // Collect method body
                let bodyLines = [line];
                for (let j = i + 1; j < lines.length && braceDepth > 0; j++) {
                    const bodyLine = lines[j];
                    bodyLines.push(bodyLine);
                    braceDepth += (bodyLine.match(/\{/g) || []).length;
                    braceDepth -= (bodyLine.match(/\}/g) || []).length;
                    if (braceDepth === 0) break;
                }
                
                // Find calls in method body
                const foundCalls = this.findCallsInJava(bodyLines.join('\n'));
                for (const call of foundCalls) {
                    calls.push({
                        from: fullName,
                        to: call,
                        file: '',
                        line: i + 1
                    });
                }
                
                inMethod = false;
                continue;
            }

            // End of class detection
            if (inClass && trimmed === '}') {
                inClass = false;
                className = '';
            }
        }
        
        return { symbols, calls };
    }

    findCallsInJava(body) {
        const calls = new Set();
        const lines = body.split('\n');
        const keywords = new Set(['if', 'for', 'while', 'switch', 'return', 'new', 'try', 
            'catch', 'finally', 'throw', 'throws', 'implements', 'extends', 'instanceof',
            'this', 'super', 'class', 'interface', 'enum', 'void', 'boolean', 'int', 
            'long', 'double', 'float', 'char', 'byte', 'short']);
        
        for (const line of lines) {
            // Match method calls: object.method() or method()
            const matches = line.matchAll(/(?:[\w.]+\.)?(\w+)\s*\(/g);
            for (const match of matches) {
                const callName = match[1];
                if (!keywords.has(callName) && !callName.startsWith('_')) {
                    calls.add(callName);
                }
            }
        }
        return Array.from(calls);
    }

    // ==================== JAVASCRIPT (Enhanced) ====================
    parseJavaScript(content) {
        const symbols = [];
        const calls = [];
        const lines = content.split('\n');
        let inClass = false;
        let className = '';
        let inFunction = false;
        let currentFunction = '';
        let functionBody = [];
        let braceDepth = 0;

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const trimmed = line.trim();
            
            // Class detection
            const classMatch = trimmed.match(/^class\s+(\w+)/);
            if (classMatch) {
                className = classMatch[1];
                inClass = true;
                symbols.push({ type: 'class', name: className, line: i + 1 });
                continue;
            }

            // Function declaration
            const funcMatch = trimmed.match(/^(?:async\s+)?function\s+(\w+)\s*\(([^)]*)\)/);
            if (funcMatch && !trimmed.includes('=>')) {
                const name = funcMatch[1];
                const fullName = inClass ? `${className}.${name}` : name;
                const type = inClass ? 'method' : 'function';
                
                symbols.push({
                    type: type,
                    name: fullName,
                    line: i + 1,
                    params: funcMatch[2] ? funcMatch[2].split(',').map(p => p.trim()) : []
                });

                // Collect function body
                currentFunction = fullName;
                inFunction = true;
                functionBody = [];
                braceDepth = 0;
                let foundBody = false;
                
                for (let j = i + 1; j < lines.length; j++) {
                    const bodyLine = lines[j];
                    if (bodyLine.includes('{')) {
                        foundBody = true;
                        braceDepth++;
                    }
                    if (foundBody) {
                        functionBody.push(bodyLine);
                        braceDepth += (bodyLine.match(/\{/g) || []).length;
                        braceDepth -= (bodyLine.match(/\}/g) || []).length;
                        if (braceDepth === 0) break;
                    }
                }
                
                const foundCalls = this.findCallsInJavaScript(functionBody.join('\n'));
                for (const call of foundCalls) {
                    calls.push({
                        from: fullName,
                        to: call,
                        file: '',
                        line: i + 1
                    });
                }
                
                inFunction = false;
                continue;
            }

            // Arrow function
            const arrowMatch = trimmed.match(/^(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s*)?\([^)]*\)\s*=>/);
            if (arrowMatch && !inClass) {
                symbols.push({
                    type: 'function',
                    name: arrowMatch[1],
                    line: i + 1,
                    params: []
                });
            }

            // Class method (without function keyword)
            const methodMatch = trimmed.match(/^(\w+)\s*\([^)]*\)\s*\{/);
            if (methodMatch && inClass) {
                const fullName = `${className}.${methodMatch[1]}`;
                symbols.push({
                    type: 'method',
                    name: fullName,
                    line: i + 1,
                    params: []
                });
            }

            // End of class
            if (inClass && trimmed === '}') {
                inClass = false;
                className = '';
            }
        }
        
        return { symbols, calls };
    }

    findCallsInJavaScript(body) {
        const calls = new Set();
        const lines = body.split('\n');
        const keywords = new Set(['if', 'for', 'while', 'switch', 'return', 'new', 'try',
            'catch', 'finally', 'throw', 'console', 'setTimeout', 'setInterval', 
            'clearTimeout', 'clearInterval', 'require', 'import', 'export', 'default',
            'async', 'await', 'Promise', 'then', 'catch', 'finally']);
        
        for (const line of lines) {
            // Match function calls
            const matches = line.matchAll(/\b(\w+)\s*\(/g);
            for (const match of matches) {
                const callName = match[1];
                if (!keywords.has(callName) && !callName.startsWith('_')) {
                    calls.add(callName);
                }
            }
        }
        return Array.from(calls);
    }

    // ==================== C/C++ ====================
    parseCpp(content) {
        const symbols = [];
        const calls = [];
        const lines = content.split('\n');
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            
            const classMatch = line.match(/^class\s+(\w+)/);
            if (classMatch) {
                symbols.push({ type: 'class', name: classMatch[1], line: i + 1 });
                continue;
            }
            
            const structMatch = line.match(/^struct\s+(\w+)/);
            if (structMatch) {
                symbols.push({ type: 'struct', name: structMatch[1], line: i + 1 });
                continue;
            }
            
            const funcMatch = line.match(/^[\w\*]+\s+(\w+)\s*\(([^)]*)\)\s*\{/);
            if (funcMatch && !line.includes('class') && !line.includes('struct')) {
                symbols.push({
                    type: 'function',
                    name: funcMatch[1],
                    line: i + 1,
                    params: funcMatch[2] ? funcMatch[2].split(',').map(p => p.trim()) : []
                });
            }
        }
        return { symbols, calls };
    }

    // ==================== GO ====================
    parseGo(content) {
        const symbols = [];
        const calls = [];
        const lines = content.split('\n');
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            
            const funcMatch = line.match(/^func\s+(\w+)\s*\(([^)]*)\)/);
            if (funcMatch) {
                symbols.push({
                    type: 'function',
                    name: funcMatch[1],
                    line: i + 1,
                    params: funcMatch[2] ? funcMatch[2].split(',').map(p => p.trim()) : []
                });
                continue;
            }
            
            const structMatch = line.match(/^type\s+(\w+)\s+struct/);
            if (structMatch) {
                symbols.push({ type: 'struct', name: structMatch[1], line: i + 1 });
                continue;
            }
            
            const interfaceMatch = line.match(/^type\s+(\w+)\s+interface/);
            if (interfaceMatch) {
                symbols.push({ type: 'interface', name: interfaceMatch[1], line: i + 1 });
            }
        }
        return { symbols, calls };
    }

    // ==================== RUST ====================
    parseRust(content) {
        const symbols = [];
        const calls = [];
        const lines = content.split('\n');
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            
            const fnMatch = line.match(/^fn\s+(\w+)\s*\(/);
            if (fnMatch) {
                symbols.push({ type: 'function', name: fnMatch[1], line: i + 1 });
                continue;
            }
            
            const structMatch = line.match(/^struct\s+(\w+)/);
            if (structMatch) {
                symbols.push({ type: 'struct', name: structMatch[1], line: i + 1 });
                continue;
            }
            
            const implMatch = line.match(/^impl\s+(\w+)/);
            if (implMatch) {
                symbols.push({ type: 'impl', name: implMatch[1], line: i + 1 });
                continue;
            }
            
            const traitMatch = line.match(/^trait\s+(\w+)/);
            if (traitMatch) {
                symbols.push({ type: 'trait', name: traitMatch[1], line: i + 1 });
            }
        }
        return { symbols, calls };
    }

    // ==================== RUBY ====================
    parseRuby(content) {
        const symbols = [];
        const calls = [];
        const lines = content.split('\n');
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            
            const classMatch = line.match(/^class\s+(\w+)/);
            if (classMatch) {
                symbols.push({ type: 'class', name: classMatch[1], line: i + 1 });
                continue;
            }
            
            const defMatch = line.match(/^def\s+(\w+)/);
            if (defMatch) {
                symbols.push({ type: 'function', name: defMatch[1], line: i + 1 });
                continue;
            }
            
            const moduleMatch = line.match(/^module\s+(\w+)/);
            if (moduleMatch) {
                symbols.push({ type: 'module', name: moduleMatch[1], line: i + 1 });
            }
        }
        return { symbols, calls };
    }

    // ==================== PHP ====================
    parsePhp(content) {
        const symbols = [];
        const calls = [];
        const lines = content.split('\n');
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i].trim();
            
            const classMatch = line.match(/^class\s+(\w+)/);
            if (classMatch) {
                symbols.push({ type: 'class', name: classMatch[1], line: i + 1 });
                continue;
            }
            
            const funcMatch = line.match(/^function\s+(\w+)\s*\(/);
            if (funcMatch) {
                symbols.push({ type: 'function', name: funcMatch[1], line: i + 1 });
                continue;
            }
            
            const interfaceMatch = line.match(/^interface\s+(\w+)/);
            if (interfaceMatch) {
                symbols.push({ type: 'interface', name: interfaceMatch[1], line: i + 1 });
            }
        }
        return { symbols, calls };
    }

    // ==================== GENERIC ====================
    parseGeneric(content) {
        const symbols = [];
        const calls = [];
        const lines = content.split('\n');
        const patterns = [
            { regex: /(?:def|function|void|async\s+function)\s+(\w+)\s*\(/, type: 'function' },
            { regex: /(?:class|struct|interface|trait)\s+(\w+)/, type: 'class' }
        ];
        
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            for (const pattern of patterns) {
                const match = line.match(pattern.regex);
                if (match) {
                    symbols.push({ type: pattern.type, name: match[1], line: i + 1 });
                }
            }
        }
        return { symbols, calls };
    }
}