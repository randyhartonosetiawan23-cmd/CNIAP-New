package startup

import (
	"log/slog"
	"net"
	"time"
)

// WaitForTCP strictly blocks until the address (host:port) is reachable.
// Uses structured logging (slog) for production-ready output.
func WaitForTCP(name, address string, timeout time.Duration) {
	slog.Info("[gate] Waiting for service to be ready...", "service", name, "address", address)

	start := time.Now()
	for {
		conn, err := net.DialTimeout("tcp", address, 2*time.Second)
		if err == nil {
			_ = conn.Close()
			slog.Info("[gate] Service is UP and reachable", "service", name, "address", address)
			return
		}

		// Log every 5 seconds
		if time.Since(start).Seconds() > 5 && int(time.Since(start).Seconds())%5 == 0 {
			slog.Warn("[gate] Service still unavailable", "service", name, "error", err.Error())
		}

		time.Sleep(1 * time.Second)
	}
}

