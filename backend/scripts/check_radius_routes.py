from app.domains.radius.router import router

print(f"Total routes in radius router: {len(router.routes)}")
for route in router.routes:
    print(f"Path: {route.path}")
