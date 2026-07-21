# Frontend Mastery: Vite & React Query

<!-- 2026-07-20 / Create Vite & React 19 deep dive guide / Next.js replaced with Vite + React 19 SPA / Learning documentation accuracy / none -->

## 1. SPA Architecture (Vite & React Router)
We use a **Single Page Application (SPA)** architecture powered by Vite and React Router v7 for client-side navigation.

### Client-Side Rendering (CSR)
- All routing and rendering happen in the browser.
- FastAPI backend serves as a pure REST API gateway.
- Static assets are generated at build time via Vite (`dist/` folder) and served directly by Nginx or a CDN, providing maximum responsiveness and sub-millisecond route transitions.

### Visual Architecture
```mermaid
graph TD
    App[AppRoutes.tsx (React Router)] -->|Resolves Route| Home[Home View]
    App --> Users[Users View]
    Users -->|Queries API via Axios| API[FastAPI /api/v1]
    API --> DB[(TimescaleDB)]
    Users --> UserTable[UserTable Component]
    UserTable --> ActionBtn[ActionButton Component]
    style ActionBtn fill:#f9f,stroke:#333
    style UserTable fill:#f9f,stroke:#333
```

### Routing & Views
- `frontend/src/routes/AppRoutes.tsx`: Defines all browser routes dynamically.
- `frontend/src/app/`: Contains the page views organized by domain (auth, dashboard, monitoring).
- `frontend/src/components/`: Split into atomic atomic elements (`ui/`) and feature-specific blocks (`features/`).

---

## 2. React Query (TanStack Query)
We do not use raw `useEffect` for data fetching. This avoids race conditions, memory leaks, and "fetch waterfalls".

### The `useQuery` Hook
Used for **Reading** data (GET).
```tsx
const { data, isLoading, error } = useQuery({
  queryKey: ['users', page], // Cache Key for query invalidation
  queryFn: () => fetchUsers(page), // API Axios fetcher
  staleTime: 5 * 60 * 1000, // Data remains fresh for 5 mins
});
```

### The `useMutation` Hook
Used for **Writing** and modifying data (POST/PUT/DELETE).
```tsx
const mutation = useMutation({
  mutationFn: deleteUser,
  onSuccess: () => {
    // Invalidate Cache to trigger auto-refetch
    queryClient.invalidateQueries({ queryKey: ['users'] });
    toast.success("User deleted successfully!");
  }
});
```
*This is the key to reactive user interfaces: modifying data triggers automatic updates of all related components in the UI tree without manual array filtering.*
