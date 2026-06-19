// src/analyzer.js
// Enhanced call chain and dependency analysis

export class CodeAnalyzer {
    constructor() {
        this.graph = new Map();          // Forward graph: function -> calls
        this.reverseGraph = new Map();   // Reverse graph: function -> callers
        this.functionMap = new Map();    // function -> { type, file, line }
        this.callCount = 0;
    }

    analyzeDependencies(symbols, calls) {
        // Reset state
        this.graph.clear();
        this.reverseGraph.clear();
        this.functionMap.clear();
        this.callCount = 0;

        // Build function map from symbols
        for (const [filePath, symbolList] of Object.entries(symbols)) {
            for (const symbol of symbolList) {
                const fullName = symbol.name;
                if (!this.functionMap.has(fullName)) {
                    this.functionMap.set(fullName, {
                        type: symbol.type,
                        file: filePath,
                        line: symbol.line,
                        args: symbol.args || symbol.params || []
                    });
                }
            }
        }

        // Build call graph from calls
        for (const call of (calls || [])) {
            const from = call.from;
            const to = call.to;
            
            if (!from || !to) continue;
            
            // Forward graph
            if (!this.graph.has(from)) {
                this.graph.set(from, new Set());
            }
            this.graph.get(from).add(to);
            
            // Reverse graph
            if (!this.reverseGraph.has(to)) {
                this.reverseGraph.set(to, new Set());
            }
            this.reverseGraph.get(to).add(from);
            
            this.callCount++;
        }

        // Add isolated functions (no calls)
        for (const [funcName, info] of this.functionMap) {
            if (!this.graph.has(funcName)) {
                this.graph.set(funcName, new Set());
            }
        }

        return {
            nodes: this.functionMap.size,
            edges: this.callCount,
            functions: Array.from(this.functionMap.keys()),
            callGraph: this._getCallGraph()
        };
    }

    findCallChain(functionName, depth = 3) {
        const chain = [];
        const visited = new Set();
        
        // Check if function exists
        const funcInfo = this.functionMap.get(functionName);
        if (!funcInfo) {
            return [];
        }

        // Get callers (who calls this function)
        const callers = this.reverseGraph.get(functionName) || new Set();
        
        // Get callees (who this function calls)
        const callees = this.graph.get(functionName) || new Set();

        // Add callers (reverse depth)
        for (const caller of callers) {
            const info = this.functionMap.get(caller);
            chain.push({
                function: caller,
                depth: -1,
                file: info?.file || 'unknown',
                line: info?.line || 0,
                type: info?.type || 'unknown',
                direction: 'caller'
            });
        }

        // Add current function (depth 0)
        chain.push({
            function: functionName,
            depth: 0,
            file: funcInfo.file,
            line: funcInfo.line,
            type: funcInfo.type,
            args: funcInfo.args,
            direction: 'current'
        });

        // Add callees (positive depth)
        for (const callee of callees) {
            const info = this.functionMap.get(callee);
            chain.push({
                function: callee,
                depth: 1,
                file: info?.file || 'unknown',
                line: info?.line || 0,
                type: info?.type || 'unknown',
                direction: 'callee'
            });
        }

        // Recursive traversal for deeper callers
        const traverseCallers = (node, currentDepth) => {
            if (currentDepth > depth || chain.length > 50 || visited.has(node)) return;
            visited.add(node);
            
            const parents = this.reverseGraph.get(node) || new Set();
            for (const parent of parents) {
                if (!visited.has(parent)) {
                    const info = this.functionMap.get(parent);
                    chain.push({
                        function: parent,
                        depth: -currentDepth - 1,
                        file: info?.file || 'unknown',
                        line: info?.line || 0,
                        type: info?.type || 'unknown',
                        direction: 'caller'
                    });
                    traverseCallers(parent, currentDepth + 1);
                }
            }
        };

        // Recursive traversal for deeper callees
        const traverseCallees = (node, currentDepth) => {
            if (currentDepth > depth || chain.length > 50 || visited.has(node)) return;
            visited.add(node);
            
            const children = this.graph.get(node) || new Set();
            for (const child of children) {
                if (!visited.has(child)) {
                    const info = this.functionMap.get(child);
                    chain.push({
                        function: child,
                        depth: currentDepth + 1,
                        file: info?.file || 'unknown',
                        line: info?.line || 0,
                        type: info?.type || 'unknown',
                        direction: 'callee'
                    });
                    traverseCallees(child, currentDepth + 1);
                }
            }
        };

        // Start traversal from callers and callees
        for (const caller of callers) {
            traverseCallers(caller, 1);
        }
        for (const callee of callees) {
            traverseCallees(callee, 1);
        }

        // Sort by depth
        chain.sort((a, b) => a.depth - b.depth);
        
        return chain;
    }

    findImpactAnalysis(functionName) {
        const impacted = new Set();
        const visited = new Set();
        
        const findImpacted = (node) => {
            if (visited.has(node)) return;
            visited.add(node);
            
            const callers = this.reverseGraph.get(node) || new Set();
            for (const caller of callers) {
                impacted.add(caller);
                findImpacted(caller);
            }
        };
        
        findImpacted(functionName);
        
        return {
            function: functionName,
            impactedFunctions: Array.from(impacted),
            totalImpacted: impacted.size,
            impactChain: this._getImpactChain(functionName)
        };
    }

    findDependencies(functionName) {
        const dependencies = new Set();
        const visited = new Set();
        
        const findDeps = (node) => {
            if (visited.has(node)) return;
            visited.add(node);
            
            const callees = this.graph.get(node) || new Set();
            for (const callee of callees) {
                dependencies.add(callee);
                findDeps(callee);
            }
        };
        
        findDeps(functionName);
        
        return {
            function: functionName,
            dependencies: Array.from(dependencies),
            totalDependencies: dependencies.size
        };
    }

    getFunctionInfo(functionName) {
        return this.functionMap.get(functionName) || null;
    }

    getAllFunctions() {
        return Array.from(this.functionMap.entries()).map(([name, info]) => ({
            name,
            ...info
        }));
    }

    getStats() {
        return {
            totalFunctions: this.functionMap.size,
            totalCalls: this.callCount,
            avgCallsPerFunction: this.functionMap.size > 0 ? 
                (this.callCount / this.functionMap.size).toFixed(2) : 0,
            mostCalled: this._getMostCalled(),
            mostCalling: this._getMostCalling()
        };
    }

    _getCallGraph() {
        const graph = {};
        for (const [from, callees] of this.graph) {
            graph[from] = Array.from(callees);
        }
        return graph;
    }

    _getImpactChain(functionName) {
        const chain = [];
        const visited = new Set();
        
        const traverse = (node) => {
            if (visited.has(node)) return;
            visited.add(node);
            
            const callers = this.reverseGraph.get(node) || new Set();
            for (const caller of callers) {
                chain.push(caller);
                traverse(caller);
            }
        };
        
        traverse(functionName);
        return chain;
    }

    _getMostCalled() {
        const callCounts = {};
        for (const [, callees] of this.graph) {
            for (const callee of callees) {
                callCounts[callee] = (callCounts[callee] || 0) + 1;
            }
        }
        return Object.entries(callCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(([name, count]) => ({ name, count }));
    }

    _getMostCalling() {
        const callCounts = {};
        for (const [from, callees] of this.graph) {
            callCounts[from] = callees.size;
        }
        return Object.entries(callCounts)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 10)
            .map(([name, count]) => ({ name, count }));
    }
}