# 🎨 Frontend Structure - Complete Documentation

## 1. Architecture Overview

```mermaid
flowchart TB
    subgraph "Next.js 16 Application"
        subgraph "App Router"
            LAYOUT[layout.tsx<br/>Root Layout]
            PAGE[page.tsx<br/>Pages]

            LOGIN[/login<br/>Login Page]
            DASH[/dashboard<br/>Dashboard]
            USERS[/users<br/>User Management]
            RADIUS[/radius-users<br/>RADIUS Users]
            NAS[/nas<br/>NAS Devices]
        end

        subgraph "Components"
            AUTH[AuthGuard.tsx<br/>Protected Routes]
            SIDEBAR[Sidebar.tsx<br/>Navigation]
            UI[ui/<br/>Shared Components]
        end

        subgraph "Context"
            AUTHCTX[AuthContext.tsx<br/>User State]
            THEMECTX[ThemeContext.tsx<br/>Theme State]
        end

        subgraph "Utils"
            API[api.ts<br/>API Client]
            TYPES[types.ts<br/>TypeScript]
        end
    end

    subgraph "External"
        BACKEND[FastAPI Backend]
    end

    LAYOUT --> PAGE
    PAGE --> LOGIN
    PAGE --> DASH
    PAGE --> USERS
    PAGE --> RADIUS
    PAGE --> NAS

    DASH --> AUTH
    USERS --> AUTH
    RADIUS --> AUTH
    NAS --> AUTH

    AUTH --> AUTHCTX
    AUTH --> API
    API --> BACKEND

    style LAYOUT fill:#4CAF50,color:#fff
    style AUTH fill:#2196F3,color:#fff
```

---

## 2. Directory Structure

```
frontend/
├── src/
│   ├── app/                           # App Router (Next.js 13+)
│   │   ├── layout.tsx                 # Root layout (2.4KB)
│   │   ├── page.tsx                   # Home page (redirect)
│   │   ├── globals.css                # Global styles
│   │   ├── favicon.ico
│   │   │
│   │   ├── login/
│   │   │   └── page.tsx               # Login page
│   │   │
│   │   ├── dashboard/
│   │   │   └── page.tsx               # Main dashboard
│   │   │
│   │   ├── users/
│   │   │   └── page.tsx               # Admin users
│   │   │
│   │   ├── radius-users/
│   │   │   └── page.tsx               # RADIUS users
│   │   │
│   │   ├── nas/
│   │   │   └── page.tsx               # NAS devices
│   │   │
│   │   ├── profiles/
│   │   │   └── page.tsx               # Access profiles
│   │   │
│   │   └── plans/
│   │       └── page.tsx               # Internet plans
│   │
│   ├── components/
│   │   ├── AuthGuard.tsx              # Auth protection wrapper
│   │   ├── Sidebar.tsx                # Navigation sidebar
│   │   └── ui/
│   │       ├── ErrorBoundary.tsx
│   │       ├── Button.tsx
│   │       ├── Input.tsx
│   │       ├── Modal.tsx
│   │       ├── Table.tsx
│   │       ├── Card.tsx
│   │       └── Loading.tsx
│   │
│   ├── context/
│   │   ├── AuthContext.tsx            # Authentication state
│   │   ├── ThemeContext.tsx           # Dark/light mode
│   │   └── index.ts                   # Exports
│   │
│   ├── types/
│   │   └── index.ts                   # TypeScript definitions
│   │
│   ├── utils/
│   │   ├── api.ts                     # API client (fetch wrapper)
│   │   └── helpers.ts                 # Utility functions
│   │
│   └── middleware.ts                  # Auth middleware
│
├── public/
│   ├── images/
│   └── icons/
│
├── Dockerfile
├── package.json
├── tailwind.config.ts
├── tsconfig.json
└── next.config.js
```

---

## 3. Component Hierarchy

```mermaid
flowchart TB
    subgraph "Root"
        HTML[html]
        BODY[body]
    end

    subgraph "Providers"
        AUTHP[AuthProvider]
        THEMEP[ThemeProvider]
    end

    subgraph "Layout"
        LAYOUT[RootLayout]
        SIDEBAR[Sidebar]
        MAIN[Main Content]
    end

    subgraph "Pages"
        DASH[DashboardPage]
        USERS[UsersPage]
        RADIUS[RadiusPage]
    end

    subgraph "Components"
        GUARD[AuthGuard]
        TABLE[DataTable]
        FORM[FormComponents]
        MODAL[Modal]
    end

    HTML --> BODY
    BODY --> AUTHP
    AUTHP --> THEMEP
    THEMEP --> LAYOUT
    LAYOUT --> SIDEBAR
    LAYOUT --> MAIN
    MAIN --> GUARD
    GUARD --> DASH
    GUARD --> USERS
    GUARD --> RADIUS

    DASH --> TABLE
    USERS --> TABLE
    USERS --> FORM
    USERS --> MODAL
```

---

## 4. Authentication Flow

```mermaid
sequenceDiagram
    autonumber
    participant U as User
    participant MW as Middleware
    participant LP as Login Page
    participant AC as AuthContext
    participant API as API Client
    participant BE as Backend

    Note over U,BE: Initial Page Load
    U->>MW: Access /dashboard
    MW->>MW: Check cookies
    MW-->>U: Redirect to /login

    Note over U,BE: Login Flow
    U->>LP: Enter credentials
    LP->>API: POST /auth/login
    API->>BE: Login request
    BE-->>API: {access_token, refresh_token}
    API->>AC: setUser(token)
    AC->>AC: Store in localStorage
    AC->>AC: Set cookie
    AC-->>LP: Login success
    LP-->>U: Redirect to /dashboard

    Note over U,BE: Authenticated Request
    U->>MW: Access /users
    MW->>MW: Check cookie ✓
    MW-->>U: Allow access
    U->>API: GET /users
    API->>API: Add Authorization header
    API->>BE: Request with token
    BE-->>API: User list
    API-->>U: Render data

    Note over U,BE: Token Refresh
    API->>BE: Request (token expired)
    BE-->>API: 401 Unauthorized
    API->>BE: POST /auth/refresh
    BE-->>API: New access_token
    API->>API: Retry original request
```

---

## 5. AuthContext Implementation

```typescript
// context/AuthContext.tsx

import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import { api } from "@/utils/api";

interface User {
  id: number;
  username: string;
  email: string;
  role: string;
  permissions: string[];
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  hasPermission: (permission: string) => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    // Check for existing session on mount
    checkAuth();
  }, []);

  const checkAuth = async () => {
    try {
      const token = localStorage.getItem("access_token");
      if (!token) {
        setIsLoading(false);
        return;
      }

      const userData = await api.get("/auth/me");
      setUser(userData);
    } catch {
      // Token invalid, clear storage
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (username: string, password: string) => {
    const response = await api.post("/auth/login", { username, password });

    localStorage.setItem("access_token", response.access_token);
    localStorage.setItem("refresh_token", response.refresh_token);

    // Set cookie for middleware
    document.cookie = `auth_token=${response.access_token}; path=/; secure; samesite=strict`;

    const userData = await api.get("/auth/me");
    setUser(userData);
  };

  const logout = async () => {
    try {
      await api.post("/auth/logout");
    } finally {
      localStorage.removeItem("access_token");
      localStorage.removeItem("refresh_token");
      document.cookie =
        "auth_token=; path=/; expires=Thu, 01 Jan 1970 00:00:01 GMT";
      setUser(null);
    }
  };

  const hasPermission = (permission: string): boolean => {
    if (!user) return false;
    return (
      user.permissions.includes(permission) || user.permissions.includes("*")
    );
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: !!user,
        login,
        logout,
        hasPermission,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within AuthProvider");
  }
  return context;
}
```

---

## 6. API Client

```typescript
// utils/api.ts

const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api/v1";

interface ApiOptions {
  method?: string;
  body?: any;
  headers?: Record<string, string>;
}

class ApiClient {
  private baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  private async request<T>(
    endpoint: string,
    options: ApiOptions = {}
  ): Promise<T> {
    const token =
      typeof window !== "undefined"
        ? localStorage.getItem("access_token")
        : null;

    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...options.headers,
    };

    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }

    const response = await fetch(`${this.baseUrl}${endpoint}`, {
      method: options.method || "GET",
      headers,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });

    // Handle 401 - try refresh
    if (response.status === 401) {
      const refreshed = await this.refreshToken();
      if (refreshed) {
        // Retry original request
        return this.request(endpoint, options);
      }
      throw new Error("Unauthorized");
    }

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || "Request failed");
    }

    return response.json();
  }

  private async refreshToken(): Promise<boolean> {
    const refreshToken = localStorage.getItem("refresh_token");
    if (!refreshToken) return false;

    try {
      const response = await fetch(`${this.baseUrl}/auth/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });

      if (!response.ok) return false;

      const data = await response.json();
      localStorage.setItem("access_token", data.access_token);
      return true;
    } catch {
      return false;
    }
  }

  async get<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint);
  }

  async post<T>(endpoint: string, body?: any): Promise<T> {
    return this.request<T>(endpoint, { method: "POST", body });
  }

  async put<T>(endpoint: string, body: any): Promise<T> {
    return this.request<T>(endpoint, { method: "PUT", body });
  }

  async delete<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: "DELETE" });
  }
}

export const api = new ApiClient(API_BASE);
```

---

## 7. Middleware (Route Protection)

```typescript
// middleware.ts

import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Routes that don't require authentication
const publicRoutes = ["/login", "/portal", "/api/health"];

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Allow public routes
  if (publicRoutes.some((route) => pathname.startsWith(route))) {
    return NextResponse.next();
  }

  // Check for auth token
  const token = request.cookies.get("auth_token");

  if (!token) {
    // Redirect to login
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("redirect", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Token exists, allow request
  return NextResponse.next();
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static files)
     * - _next/image (image optimization)
     * - favicon.ico
     * - public files
     */
    "/((?!_next/static|_next/image|favicon.ico|public/).*)",
  ],
};
```

---

## 8. AuthGuard Component

```typescript
// components/AuthGuard.tsx

"use client";

import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { useEffect, ReactNode } from "react";
import Loading from "@/components/ui/Loading";

interface AuthGuardProps {
  children: ReactNode;
  requiredPermission?: string;
}

export default function AuthGuard({
  children,
  requiredPermission,
}: AuthGuardProps) {
  const { user, isLoading, isAuthenticated, hasPermission } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !isAuthenticated) {
      router.push("/login");
    }
  }, [isLoading, isAuthenticated, router]);

  // Show loading while checking auth
  if (isLoading) {
    return <Loading />;
  }

  // Not authenticated
  if (!isAuthenticated) {
    return null;
  }

  // Check permission if required
  if (requiredPermission && !hasPermission(requiredPermission)) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-red-600">Access Denied</h1>
          <p className="text-gray-600 mt-2">
            You don't have permission to access this page.
          </p>
          <p className="text-sm text-gray-400 mt-1">
            Required: {requiredPermission}
          </p>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
```

---

## 9. Page Example

```typescript
// app/users/page.tsx

"use client";

import { useState, useEffect } from "react";
import AuthGuard from "@/components/AuthGuard";
import Sidebar from "@/components/Sidebar";
import { api } from "@/utils/api";
import { User } from "@/types";

export default function UsersPage() {
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchUsers();
  }, []);

  const fetchUsers = async () => {
    try {
      const data = await api.get<{ items: User[] }>("/users");
      setUsers(data.items);
    } catch (err) {
      setError("Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthGuard requiredPermission="users:read">
      <div className="flex min-h-screen bg-gray-100 dark:bg-gray-900">
        <Sidebar />

        <main className="flex-1 p-8">
          <div className="flex justify-between items-center mb-6">
            <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
              User Management
            </h1>
            <button className="btn-primary">Add User</button>
          </div>

          {loading && <p>Loading...</p>}
          {error && <p className="text-red-500">{error}</p>}

          {!loading && !error && (
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow">
              <table className="min-w-full">
                <thead>
                  <tr className="border-b dark:border-gray-700">
                    <th className="px-6 py-3 text-left">Username</th>
                    <th className="px-6 py-3 text-left">Email</th>
                    <th className="px-6 py-3 text-left">Role</th>
                    <th className="px-6 py-3 text-left">Status</th>
                    <th className="px-6 py-3 text-left">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id} className="border-b dark:border-gray-700">
                      <td className="px-6 py-4">{user.username}</td>
                      <td className="px-6 py-4">{user.email}</td>
                      <td className="px-6 py-4">{user.role}</td>
                      <td className="px-6 py-4">
                        <span
                          className={`badge ${
                            user.is_active ? "badge-success" : "badge-danger"
                          }`}
                        >
                          {user.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <button className="btn-link">Edit</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>
    </AuthGuard>
  );
}
```

---

## 10. Styling (Tailwind CSS)

```typescript
// tailwind.config.ts

import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: ["./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: {
          50: "#eff6ff",
          500: "#3b82f6",
          600: "#2563eb",
          700: "#1d4ed8",
        },
        sidebar: {
          bg: "#1e293b",
          hover: "#334155",
        },
      },
    },
  },
  plugins: [],
};

export default config;
```

---

_This documentation provides complete visibility into the frontend architecture._
