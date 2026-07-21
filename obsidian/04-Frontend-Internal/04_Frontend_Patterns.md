# Frontend Development Patterns (Vite & React)

<!-- 2026-07-20 / Update title / Next.js replaced with Vite + React 19 SPA / Documentation consistency / none -->

## 1. Data Fetching (Server State)
**Goal**: Manage async data, loading states, and caching efficiently.

### ❌ Naive Approach (useEffect Spaghetti)
Manually handling loading/error states in `useEffect`. Prone to race conditions and memory leaks.
```tsx
// BAD
const [data, setData] = useState(null);
const [loading, setLoading] = useState(true);

useEffect(() => {
  fetch('/api/users')
    .then(res => res.json())
    .then(d => {
        setData(d);
        setLoading(false);
    });
}, []);

if (loading) return <Spinner />;
```

### ✅ Professional Approach (React Query)
Uses `useQuery` hook. Auto-caching, retries, deduping, and background updates.
```tsx
// GOOD
const { data, isLoading, error } = useQuery({
    queryKey: ['users'],
    queryFn: () => axios.get('/api/users').then(res => res.data)
});

if (isLoading) return <Spinner />;
if (error) return <ErrorAlert />;
return <UserList users={data} />;
```

---

## 2. Component Composition
**Goal**: Avoid "Prop Drilling" (passing data through 5 layers of components).

### ❌ Naive Approach (Prop Drilling)
Passing `user` down through `Layout -> Header -> UserMenu -> Avatar`.
```tsx
// BAD
<Layout user={user}>
  <Header user={user} />
</Layout>
```

### ✅ Professional Approach (Context or Composition)
Use **Context** for global state (Theme, Auth) or **Component Composition** (Children).

```tsx
// GOOD (Composition)
<Layout>
  <Header>
    <UserMenu user={user} />
  </Header>
</Layout>
```

---

## 3. Form Handling
**Goal**: Validate input securely and provide UX feedback.

### ✅ Professional Approach (React Hook Form + Zod)
Connects schema validation directly to UI.
```tsx
const schema = z.object({
  username: z.string().min(3),
  email: z.string().email(),
});

export default function RegisterForm() {
  const { register, handleSubmit, formState: { errors } } = useForm({
    resolver: zodResolver(schema)
  });

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <input {...register("username")} />
      {errors.username && <span>{errors.username.message}</span>}
      <button type="submit">Register</button>
    </form>
  );
}
```
