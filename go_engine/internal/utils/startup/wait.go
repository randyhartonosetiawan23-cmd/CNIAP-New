package startup

import (
	"fmt"
	"net"
	"time"
)

// WaitForTCP strictly blocks until the address (host:port) is reachable.
// It logs progress to stdout (using fmt to avoid dependency cycles with internal logger if any).
func WaitForTCP(name, address string, timeout time.Duration) {
	fmt.Printf("[gate] Waiting for %s (%s) to be ready...\n", name, address)

	start := time.Now()
	for {
		conn, err := net.DialTimeout("tcp", address, 2*time.Second)
		if err == nil {
			conn.Close()
			fmt.Printf("[gate] ✅ %s is UP and reachable.\n", name)
			return
		}

		// Log every 5 seconds
		if time.Since(start).Seconds() > 5 && int(time.Since(start).Seconds())%5 == 0 {
			fmt.Printf("[gate] %s still unavailable... (%v)\n", name, err)
		}

		time.Sleep(1 * time.Second)
	}
}
