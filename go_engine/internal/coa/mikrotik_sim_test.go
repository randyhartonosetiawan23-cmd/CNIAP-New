package coa

import (
	"context"
	"net"
	"testing"
	"time"

	"layeh.com/radius"
)

// MikroTikSimulator simulates a NAS device for CoA testing.
type MikroTikSimulator struct {
	addr   *net.UDPAddr
	conn   *net.UDPConn
	secret string
}

func NewMikroTikSimulator(secret string) (*MikroTikSimulator, error) {
	addr, err := net.ResolveUDPAddr("udp", "127.0.0.1:0")
	if err != nil {
		return nil, err
	}
	conn, err := net.ListenUDP("udp", addr)
	if err != nil {
		return nil, err
	}
	return &MikroTikSimulator{
		addr:   conn.LocalAddr().(*net.UDPAddr),
		conn:   conn,
		secret: secret,
	}, nil
}

func (m *MikroTikSimulator) Serve(ctx context.Context) {
	defer func() { _ = m.conn.Close() }()
	buf := make([]byte, 1024)
	for {
		select {
		case <-ctx.Done():
			return
		default:
			_ = m.conn.SetReadDeadline(time.Now().Add(100 * time.Millisecond))
			n, remote, err := m.conn.ReadFromUDP(buf)
			if err != nil {
				continue
			}

			packet, err := radius.Parse(buf[:n], []byte(m.secret))
			if err != nil {
				continue
			}

			// Respond ACK unless UserName is "baduser"
			code := radius.CodeDisconnectACK
			// Find UserName attribute (Type 1)
			for _, attr := range packet.Attributes {
				if attr.Type == 1 && string(attr.Attribute) == "baduser" {
					code = radius.CodeDisconnectNAK
				}
			}

			resp := packet.Response(code)
			encoded, _ := resp.Encode()
			_, _ = m.conn.WriteToUDP(encoded, remote)
		}
	}
}

func TestMikroTikCoASimulation(t *testing.T) {
	sim, err := NewMikroTikSimulator("shared-secret")
	if err != nil {
		t.Fatalf("Failed to start simulator: %v", err)
	}

	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go sim.Serve(ctx)

	client := NewClient().WithTimeout(1 * time.Second)

	t.Run("SuccessACK", func(t *testing.T) {
		req := &DisconnectRequest{
			NASIP:    "127.0.0.1",
			NASPort:  sim.addr.Port,
			Secret:   "shared-secret",
			Username: "gooduser",
		}
		result, err := client.Disconnect(context.Background(), req)
		if err != nil || !result.Success {
			t.Errorf("Expected success, got %v (err: %v)", result.Success, err)
		}
	})

	t.Run("RejectionNAK", func(t *testing.T) {
		req := &DisconnectRequest{
			NASIP:    "127.0.0.1",
			NASPort:  sim.addr.Port,
			Secret:   "shared-secret",
			Username: "baduser",
		}
		result, err := client.Disconnect(context.Background(), req)
		if err != nil {
			t.Fatal(err)
		}
		if result.Success {
			t.Error("Expected failure for baduser")
		}
	})
}
