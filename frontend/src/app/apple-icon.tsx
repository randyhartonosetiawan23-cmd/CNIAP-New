import { ImageResponse } from 'next/og';

// Route segment config
export const runtime = 'edge';
export const size = {
    width: 180,
    height: 180,
};
export const contentType = 'image/png';

// Image generation
export default function Icon() {
    return new ImageResponse(
        (
            <div
                style={{
                    fontSize: 24,
                    background: '#0f172a', // Slate-900 background
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: '36px', // Pre-baked rounded corners
                }}
            >
                <svg
                    viewBox="0 0 32 32"
                    fill="none"
                    xmlns="http://www.w3.org/2000/svg"
                    width="120"
                    height="120"
                >
                    <defs>
                        <linearGradient id="track" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#94a3b8" stopOpacity="0.4" />
                            <stop offset="100%" stopColor="#e2e8f0" stopOpacity="0.8" />
                        </linearGradient>

                        <linearGradient id="flow" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor="#06b6d4" />
                            <stop offset="100%" stopColor="#6366f1" />
                        </linearGradient>

                        <linearGradient id="core" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#06b6d4" />
                            <stop offset="100%" stopColor="#6366f1" />
                        </linearGradient>
                    </defs>

                    {/* Grouping Content Centered in 32x32 box (Translated 4px to match AppLogo) */}
                    <g transform="translate(4 4)">

                        {/* === 1. BASE RAIL (Static Structure) === */}
                        {/* Lighter color for visibility on dark background */}
                        <path
                            d="M19.5 7.5C18.5 5.5 16.5 4 14 3.5C9.5 2.5 5 5.5 4 10C3 14.5 5.5 19 10 20.5C14 21.8 18.5 20 20 16"
                            stroke="url(#track)"
                            strokeWidth="2.5"
                        />

                        {/* === 2. DATA FLOW (Stream) === */}
                        <path
                            d="M19.5 7.5C18.5 5.5 16.5 4 14 3.5C9.5 2.5 5 5.5 4 10C3 14.5 5.5 19 10 20.5C14 21.8 18.5 20 20 16"
                            stroke="url(#flow)"
                            strokeWidth="2.5"
                            strokeDasharray="10 30"
                        />

                        {/* === 3. INTELLIGENCE CORE (Center) === */}
                        <g style={{ transformOrigin: "12px 12px" }}>
                            {/* Outer Orbit */}
                            <circle
                                cx="12"
                                cy="12"
                                r="4"
                                stroke="url(#flow)"
                                strokeWidth="0.5"
                                opacity={0.8}
                            />

                            {/* Main Nucleus */}
                            <circle
                                cx="12"
                                cy="12"
                                r="2.5"
                                fill="url(#core)"
                            />
                        </g>

                    </g>
                </svg>
            </div>
        ),
        // ImageResponse options
        {
            ...size,
        }
    );
}
