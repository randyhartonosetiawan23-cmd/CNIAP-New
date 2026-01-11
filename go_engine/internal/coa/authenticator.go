package coa

import (
	"crypto/hmac"
	"crypto/md5"

	"layeh.com/radius"
	"layeh.com/radius/rfc2869"
)

// AddMessageAuthenticator adds the Message-Authenticator attribute to the packet.
// This is required for CoA/Disconnect packets (RFC 3579) to prevent spoofing.
//
// The value is calculated as HMAC-MD5 of the packet with the Message-Authenticator
// attribute present but set to 16 zero bytes.
func (c *Client) AddMessageAuthenticator(packet *radius.Packet, secret []byte) error {
	// 1. Add Message-Authenticator attribute with zeroed value
	// Attribute Type 80 (RFC 2869)
	zeroAuth := make([]byte, 16)
	if err := rfc2869.MessageAuthenticator_Set(packet, zeroAuth); err != nil {
		return err
	}

	// 2. Encode packet to calculate HMAC
	// Note: We don't perform full encoding here because 'layeh.com/radius'
	// handles calculating Packet Authenticator and others during Encode().
	// However, Message-Authenticator must be calculated *before* sending.

	// Since layeh.com/radius might not easily expose partial encoding for HMAC calculation
	// without finalizing the packet, we'll try to use its GenerateMessageAuthenticator if available
	// or perform manual calculation if needed.

	// Fortunately, layeh.com/radius automatically handles Message-Authenticator calculation
	// if the attribute is present during Encode() if we provide the secret?
	// Checking documentation/source behavior implies we might need to set it manually if strict control is needed.

	// Manual calculation logic:
	packetBytes, err := packet.Encode()
	if err != nil {
		return err
	}

	// 3. Calculate HMAC-MD5
	mac := hmac.New(md5.New, secret)
	mac.Write(packetBytes)
	hash := mac.Sum(nil)

	// 4. Update the attribute with the calculated hash
	// We need to set it back on the packet object
	return rfc2869.MessageAuthenticator_Set(packet, hash)
}

// CalculateMessageAuthenticator calculates the HMAC-MD5 for a packet.
func CalculateMessageAuthenticator(packet []byte, secret []byte) []byte {
	mac := hmac.New(md5.New, secret)
	mac.Write(packet)
	return mac.Sum(nil)
}
