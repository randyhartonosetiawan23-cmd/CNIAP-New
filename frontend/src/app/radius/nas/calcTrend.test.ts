/**
 * NOC Telemetry Calculation Test Suite
 * Validating robustness against noise, outages, and recovery scenarios.
 */

interface TrendConfig {
    noiseFloor: number;
}

function calcTrend(liveValue: number, historicalArr: number[], config: TrendConfig) {
    // 1. Array Safety
    if (historicalArr.length < 3) return 0;

    // 2. Baseline Averaging (Smoothing)
    // Take the average of the last 3 stable points (excluding the current hour)
    const baselinePoints = historicalArr.slice(-4, -1); 
    const sum = baselinePoints.reduce((a, b) => a + b, 0);
    const avgBaseline = sum / baselinePoints.length;

    // 3. Noise Floor Filtering
    // If values are below the noise floor, treat them as pure zero
    const normalizedLive = liveValue < config.noiseFloor ? 0 : liveValue;
    const normalizedBaseline = avgBaseline < config.noiseFloor ? 0 : avgBaseline;

    // 4. Comparison Logic
    if (normalizedBaseline === 0) {
        return normalizedLive > 0 ? 100 : 0;
    }

    return ((normalizedLive - normalizedBaseline) / normalizedBaseline) * 100;
}

// =============================================================================
// TEST SCENARIOS
// =============================================================================

const config: TrendConfig = { noiseFloor: 0.1 };

const scenarios = [
    {
        name: "Pure Zero Stability (0 vs 0)",
        live: 0,
        history: [0, 0, 0, 0, 0],
        expected: 0
    },
    {
        name: "Noise Suppression (0 vs tiny noise)",
        live: 0,
        history: [0, 0, 0.05, 0.02, 0.01],
        expected: 0
    },
    {
        name: "Real Outage (0 vs high traffic)",
        live: 0,
        history: [100, 100, 100, 100, 100],
        expected: -100
    },
    {
        name: "Recovery (High traffic vs 0 baseline)",
        live: 50,
        history: [0, 0, 0, 0, 0],
        expected: 100
    },
    {
        name: "Minor Fluctuation (90 vs 100 avg)",
        live: 90,
        history: [100, 100, 100, 100, 100],
        expected: -10
    }
];

console.info("--- NOC TELEMETRY CALCULATION TEST ---");
scenarios.forEach(s => {
    const result = calcTrend(s.live, s.history, config);
    const passed = Math.abs(result - s.expected) < 0.1;
    console.info(`[${passed ? 'PASS' : 'FAIL'}] ${s.name}: Result=${result.toFixed(2)}%, Expected=${s.expected}%`);
});
