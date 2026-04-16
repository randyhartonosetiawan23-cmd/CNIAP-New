# Frontend Mastery: Next.js & React Query

## 1. Next.js Architecture (App Router)
We use the modern **App Router** (`app/` directory), not the legacy `pages/`.

### Server Components (RSC) vs Client Components
- **Server Components** (Default): Rendered on the server. No `useState` or `useEffect`. Great for fetching specific data securely (direct DB access possible, but we use API for separation).
- **Client Components** (`"use client"`): Rendered on browser. Interactive (Buttons, Forms).

**Guideline**: Move logic to the "leaves" of the tree. Keep the page root as Server Component.

### Visual Architecture
```mermaid
graph TD
    Page[page.tsx (Server)] -->|Fetches Data| DB[(Database)]
    Page --> Layout[layout.tsx (Server)]
    Layout --> Sidebar[Sidebar (Client)]
    Page --> Feed[FeedList (Server)]
    Feed --> LikeBtn[LikeButton (Client)]
    style LikeBtn fill:#f9f,stroke:#333
    style Sidebar fill:#f9f,stroke:#333
```

### Routing & Layouts
- `layout.tsx`: Wraps pages. Used for Sidebars/Navbars that persist.
- `page.tsx`: The actual route content.
- `loading.tsx`: Automatically shown while `page.tsx` is calculating/fetching.

## 2. React Query (TanStack Query)
We do not use `useEffect` for data fetching. It causes race conditions, memory leaks, and "waterfalls".

### The `useQuery` Hook
Used for **Reading** data (GET).
```tsx
const { data, isLoading } = useQuery({
  queryKey: ['users', page], // Cache Key
  queryFn: () => fetchUsers(page), // Fetcher
  staleTime: 5 * 60 * 1000, // Data remains "fresh" for 5 mins
});
```

### The `useMutation` Hook
Used for **Writing** data (POST/PUT/DELETE).
```tsx
const mutation = useMutation({
  mutationFn: deleteUser,
  onSuccess: () => {
    // Invalidate Cache to trigger auto-refetch
    queryClient.invalidateQueries({ queryKey: ['users'] });
    toast.success("User deleted!");
  }
});
```
*This is the secret to "Reactive" UIs. You delete a user, and the list updates automatically without you manually filtering the array.*
