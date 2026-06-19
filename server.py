# server.py - Without Pydantic dependencies
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse, FileResponse
from fastapi.middleware.cors import CORSMiddleware
import uvicorn
import logging
import time
from datetime import datetime
from pathlib import Path
import json
import os

# Import from src folder
from src import RepoMap, CodeAnalyzer

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger("repomap-server")

# Initialize app
app = FastAPI(title="RepoMap API", version="1.0.0")

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Static files
app.mount("/static", StaticFiles(directory="static"), name="static")

# Global state
repo_map: RepoMap = None
analyzer = CodeAnalyzer()
stats = {
    'requests': 0,
    'start_time': time.time(),
    'endpoints': {}
}

# ============ MIDDLEWARE ============
@app.middleware("http")
async def track_requests(request, call_next):
    stats['requests'] += 1
    endpoint = request.url.path
    stats['endpoints'][endpoint] = stats['endpoints'].get(endpoint, 0) + 1
    response = await call_next(request)
    return response

# ============ ROUTES ============

@app.get("/")
@app.get("/dashboard")
async def dashboard():
    """Serve the dashboard"""
    return FileResponse("static/index.html")

@app.get("/api")
async def api_documentation():
    """API Documentation"""
    return {
        "name": "RepoMap API",
        "version": "1.0.0",
        "description": "Repository mapping and code analysis API",
        "endpoints": [
            {"method": "GET", "path": "/", "description": "Dashboard"},
            {"method": "GET", "path": "/api", "description": "API documentation"},
            {"method": "GET", "path": "/api/health", "description": "Health check"},
            {"method": "GET", "path": "/api/stats", "description": "Server statistics"},
            {"method": "POST", "path": "/api/init", "description": "Initialize repository"},
            {"method": "GET", "path": "/api/overview", "description": "Get repository overview"},
            {"method": "GET", "path": "/api/call-chain", "description": "Get call chain"},
            {"method": "GET", "path": "/api/query", "description": "Query codebase"},
            {"method": "GET", "path": "/api/doctor", "description": "Run diagnostics"},
            {"method": "GET", "path": "/api/routes", "description": "Get API routes"},
            {"method": "WS", "path": "/api/ws", "description": "WebSocket support"}
        ]
    }

@app.get("/api/health")
async def health_check():
    """Health check endpoint"""
    return {
        "status": "healthy",
        "uptime": time.time() - stats['start_time'],
        "timestamp": datetime.now().isoformat(),
        "repository_loaded": repo_map is not None
    }

@app.get("/api/stats")
async def get_stats():
    """Get server statistics"""
    return {
        "total_requests": stats['requests'],
        "uptime": time.time() - stats['start_time'],
        "endpoints": stats['endpoints'],
        "repository": {
            "loaded": repo_map is not None,
            "path": str(repo_map.repo_path) if repo_map else None
        }
    }

@app.post("/api/init")
async def initialize_repository(request: dict):
    """Initialize repository for analysis"""
    global repo_map
    
    try:
        repo_path = request.get('repo_path')
        branch = request.get('branch', 'main')
        
        if not repo_path:
            raise HTTPException(status_code=400, detail="repo_path is required")
        
        if not Path(repo_path).exists():
            raise HTTPException(status_code=404, detail=f"Path {repo_path} does not exist")
        
        logger.info(f"Initializing repository at {repo_path}")
        repo_map = RepoMap(repo_path)
        result = repo_map.scan_repository()
        
        return {
            "success": True,
            "message": f"Repository initialized at {repo_path}",
            "branch": branch,
            "stats": {
                "total_files": result['total_files'],
                "total_symbols": len(repo_map.symbols)
            },
            "timestamp": datetime.now().isoformat()
        }
    except Exception as e:
        logger.error(f"Failed to initialize repository: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/overview")
async def get_overview():
    """Get repository overview"""
    if not repo_map:
        raise HTTPException(status_code=400, detail="Repository not initialized. Call /api/init first.")
    
    try:
        overview = repo_map.get_overview()
        return overview
    except Exception as e:
        logger.error(f"Failed to get overview: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/call-chain")
async def get_call_chain(function: str, depth: int = 3):
    """Get call chain for a function"""
    if not repo_map:
        raise HTTPException(status_code=400, detail="Repository not initialized. Call /api/init first.")
    
    if not function:
        raise HTTPException(status_code=400, detail="function parameter is required")
    
    try:
        # Analyze dependencies first
        analyzer.analyze_dependencies(repo_map.symbols)
        chain = analyzer.find_call_chain(function, depth)
        return {
            "function": function,
            "depth": depth,
            "chain": chain,
            "total": len(chain)
        }
    except Exception as e:
        logger.error(f"Failed to get call chain: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/query")
async def query_codebase(q: str, type: str = "symbol", limit: int = 10):
    """Query the codebase"""
    if not repo_map:
        raise HTTPException(status_code=400, detail="Repository not initialized. Call /api/init first.")
    
    if not q:
        raise HTTPException(status_code=400, detail="q parameter is required")
    
    try:
        results = []
        
        if type == "symbol":
            # Search symbols
            for file_path, symbols in repo_map.symbols.items():
                for symbol in symbols:
                    if q.lower() in symbol['name'].lower():
                        results.append({
                            "file": file_path,
                            "symbol": symbol,
                            "type": "symbol",
                            "score": 1.0
                        })
                        if len(results) >= limit:
                            break
                if len(results) >= limit:
                    break
        
        elif type == "file":
            # Search files
            for file_path in repo_map.file_tree.keys():
                if q.lower() in str(file_path).lower():
                    results.append({
                        "file": str(file_path),
                        "type": "file",
                        "score": 1.0
                    })
                    if len(results) >= limit:
                        break
        
        return {
            "query": q,
            "type": type,
            "results": results[:limit],
            "total": len(results)
        }
    except Exception as e:
        logger.error(f"Failed to query: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/doctor")
async def run_diagnostics():
    """Run diagnostics on the repository"""
    if not repo_map:
        raise HTTPException(status_code=400, detail="Repository not initialized. Call /api/init first.")
    
    try:
        issues = []
        warnings = []
        
        # Check for common issues
        if not repo_map.symbols:
            warnings.append("No symbols found in repository")
        
        if len(repo_map.file_tree) == 0:
            issues.append("Repository appears to be empty")
        
        # Check for large files
        for root, _, files in os.walk(repo_map.repo_path):
            for file in files:
                file_path = Path(root) / file
                try:
                    if file_path.stat().st_size > 1024 * 1024:  # 1MB
                        warnings.append(f"Large file detected: {file_path}")
                except:
                    pass
        
        return {
            "status": "warning" if warnings else "healthy",
            "issues": issues,
            "warnings": warnings,
            "recommendations": [
                "Ensure repository has source code files",
                "Check for proper file permissions",
                "Verify all dependencies are installed"
            ],
            "timestamp": datetime.now().isoformat()
        }
    except Exception as e:
        logger.error(f"Diagnostics failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/routes")
async def get_routes():
    """Get all available API routes"""
    routes = []
    for route in app.routes:
        if hasattr(route, "methods"):
            routes.append({
                "path": route.path,
                "methods": list(route.methods) if route.methods else ["GET"]
            })
    return {
        "routes": routes,
        "total": len(routes)
    }

# ============ WEBSOCKET ============
@app.websocket("/api/ws")
async def websocket_endpoint(websocket: WebSocket):
    """WebSocket for real-time updates"""
    await websocket.accept()
    logger.info(f"WebSocket client connected")
    
    try:
        while True:
            data = await websocket.receive_text()
            logger.info(f"Received WebSocket message: {data}")
            
            # Handle different message types
            if data == "ping":
                await websocket.send_text("pong")
            elif data == "stats":
                stats_data = await get_stats()
                await websocket.send_text(json.dumps({
                    "type": "stats",
                    "data": stats_data
                }))
            elif data == "overview" and repo_map:
                overview = repo_map.get_overview()
                await websocket.send_text(json.dumps({
                    "type": "overview",
                    "data": overview
                }))
            else:
                await websocket.send_text(json.dumps({
                    "type": "error",
                    "message": f"Unknown command: {data}"
                }))
    except WebSocketDisconnect:
        logger.info("WebSocket client disconnected")
    except Exception as e:
        logger.error(f"WebSocket error: {e}")

# ============ STARTUP ============
@app.on_event("startup")
async def startup_event():
    """Startup tasks"""
    logger.info("🚀 RepoMap Server starting...")
    logger.info("📝 Available endpoints (CORS enabled):")
    logger.info("  GET  /              - Dashboard (serves index.html)")
    logger.info("  GET  /dashboard     - Dashboard (serves index.html)")
    logger.info("  GET  /api           - API documentation")
    logger.info("  GET  /api/health    - Health check")
    logger.info("  GET  /api/stats     - Server statistics")
    logger.info("  POST /api/init      - Initialize repository")
    logger.info("  GET  /api/overview  - Get repository overview")
    logger.info("  GET  /api/call-chain - Get call chain")
    logger.info("  GET  /api/query     - Query codebase")
    logger.info("  GET  /api/doctor    - Run diagnostics")
    logger.info("  GET  /api/routes    - Get API routes")
    logger.info("  WS   /api/ws        - WebSocket support")
    
    # Create static directory if it doesn't exist
    Path("static").mkdir(exist_ok=True)

# ============ MAIN ============
if __name__ == "__main__":
    uvicorn.run(
        "server:app",
        host="0.0.0.0",
        port=8000,
        reload=True,
        log_level="info"
    )