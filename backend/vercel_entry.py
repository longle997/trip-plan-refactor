"""Expose the existing ASGI app under Vercel's /api service prefix."""
from app.main import app as tripplan_app


async def app(scope, receive, send):
    if scope['type'] in ('http', 'websocket'):
        scope = dict(scope)
        path = scope.get('path', '')
        if path == '/api' or path.startswith('/api/'):
            scope['path'] = path[4:] or '/'
            if 'raw_path' in scope:
                scope['raw_path'] = scope['raw_path'][4:] or b'/'
    await tripplan_app(scope, receive, send)
