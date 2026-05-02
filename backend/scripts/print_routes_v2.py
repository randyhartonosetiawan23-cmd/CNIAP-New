from app.main import app

print(f"Total routes: {len(app.routes)}")
for route in app.routes:
    if hasattr(route, 'path'):
        print(f"Path: {route.path}")
    elif hasattr(route, 'routes'):
        for sub in route.routes:
            print(f"Sub-Path: {sub.path}")
