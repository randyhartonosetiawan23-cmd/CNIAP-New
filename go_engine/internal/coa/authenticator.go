package coa

import (
	"crypto/hmac"
	"crypto/md5"
	"fmt"

	"layeh.com/radius"
	"layeh.com/radius/rfc2869"
)

// AddMessageAuthenticator adds the Message-Authenticator (Attr 80) and calculates HMAC
// exactly according to RFC 5176 and RFC 3579.
func (c *Client) AddMessageAuthenticator(packet *radius.Packet, secret []byte) error {
	// Guardrails: Message-Authenticator here is intended only for RFC 5176
	// request packets sent by this CoA client.
	if packet == nil {
		return fmt.Errorf("packet is nil")
	}
	if packet.Code != radius.CodeCoARequest && packet.Code != radius.CodeDisconnectRequest {
		return fmt.Errorf("unsupported packet code for CoA authenticator: %d", packet.Code)
	}

	// 1. Add zeroed Message-Authenticator attribute (place holder)
	zeroAuth := make([]byte, 16)
	if err := rfc2869.MessageAuthenticator_Set(packet, zeroAuth); err != nil {
		return err
	}

	// 2. For CoA/Disconnect Requests (RFC 5176 Section 2.2), the Message-Authenticator
	// MUST be calculated using a Request Authenticator value of 16 zero octets.
	packet.Authenticator = [16]byte{}
	
	// We MUST use MarshalBinary() here instead of Encode().
	// Encode() would automatically calculate the final MD5 Response/Request Authenticator
	// based on the zeroed MAC, violating the protocol. MarshalBinary keeps it zero.
	packetBytes, err := packet.MarshalBinary()
	if err != nil {
		return err
	}

	// 3. Calculate HMAC-MD5 over the packet where Request Authenticator is 0
	mac := hmac.New(md5.New, secret)
	mac.Write(packetBytes)
	msgAuth := mac.Sum(nil)

	// 4. Update the attribute on the packet with the calculated HMAC
	return rfc2869.MessageAuthenticator_Set(packet, msgAuth)
}

// FinalizeAndEncode prepares the packet for transmission by calculating signatures
// and returning the final byte slice.
func (c *Client) FinalizeAndEncode(packet *radius.Packet, secret []byte) ([]byte, error) {
	// 1. Add and calculate Message-Authenticator (HMAC)
	if err := c.AddMessageAuthenticator(packet, secret); err != nil {
		return nil, err
	}
	
	// 2. Finally, Encode() automatically hashes the packet and injects
	// the final RFC 5176 Request Authenticator into offset [4:20],
	// inherently utilizing the finalized Message-Authenticator within the attributes.
	return packet.Encode()
}

// CalculateMessageAuthenticator calculates HMAC-MD5 over a byte slice.
// [INTERNAL] Used for testing and manual validation.
func CalculateMessageAuthenticator(packet []byte, secret []byte) []byte {
	mac := hmac.New(md5.New, secret)
	mac.Write(packet)
	return mac.Sum(nil)
}
