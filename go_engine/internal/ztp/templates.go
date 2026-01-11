package ztp

// ═══════════════════════════════════════════════════════════════════════════════
// CNIAP - ZTP Config Templates
// ═══════════════════════════════════════════════════════════════════════════════
//
// Configuration templates for Zero-Touch Provisioning of network devices.
// Currently supports MikroTik RouterOS.
//
// @module internal/ztp/templates.go
// @author CNIAP Team

import (
	"bytes"
	"text/template"
)

// TemplateConfig contains variables for template rendering
type TemplateConfig struct {
	// Device identity
	Hostname    string
	DeviceIP    string
	Gateway     string
	Netmask     string
	DNS1        string
	DNS2        string

	// RADIUS settings
	RadiusServer   string
	RadiusSecret   string
	RadiusAuthPort int
	RadiusAcctPort int

	// SNMP settings
	SNMPCommunity string
	SNMPContact   string
	SNMPLocation  string

	// Hotspot settings (if applicable)
	HotspotEnabled   bool
	HotspotInterface string
	HotspotPoolStart string
	HotspotPoolEnd   string

	// NTP settings
	NTPServer string
	Timezone  string
}

// Default values for new devices
func DefaultTemplateConfig() TemplateConfig {
	return TemplateConfig{
		DNS1:           "8.8.8.8",
		DNS2:           "8.8.4.4",
		RadiusAuthPort: 1812,
		RadiusAcctPort: 1813,
		SNMPCommunity:  "public",
		NTPServer:      "id.pool.ntp.org",
		Timezone:       "Asia/Jakarta",
	}
}

// ═══════════════════════════════════════════════════════════════════════════════
// MIKROTIK ROUTEROS TEMPLATE
// ═══════════════════════════════════════════════════════════════════════════════

var mikrotikBaseTemplate = `
# ================================================================
# MikroTik RouterOS Configuration - CNIAP ZTP Generated
# Hostname: {{.Hostname}}
# Generated for CNIAP Campus Network Automation
# ================================================================

# --- System Identity ---
/system identity set name="{{.Hostname}}"

# --- IP Configuration ---
/ip address add address={{.DeviceIP}}/{{.Netmask}} interface=ether1 comment="WAN/Uplink"

# --- Default Gateway ---
/ip route add dst-address=0.0.0.0/0 gateway={{.Gateway}}

# --- DNS Configuration ---
/ip dns set servers={{.DNS1}},{{.DNS2}} allow-remote-requests=yes

# --- NTP Client ---
/system ntp client set enabled=yes primary-ntp={{.NTPServer}}

# --- SNMP Configuration ---
/snmp set enabled=yes trap-community={{.SNMPCommunity}} \
    contact="{{.SNMPContact}}" location="{{.SNMPLocation}}"
/snmp community add name={{.SNMPCommunity}} security=none

# --- RADIUS Configuration ---
/radius add service=hotspot,login,wireless address={{.RadiusServer}} \
    secret="{{.RadiusSecret}}" authentication-port={{.RadiusAuthPort}} \
    accounting-port={{.RadiusAcctPort}} timeout=3000ms

{{if .HotspotEnabled}}
# --- Hotspot Configuration ---
/ip pool add name=hs-pool ranges={{.HotspotPoolStart}}-{{.HotspotPoolEnd}}
/ip dhcp-server add name=hs-dhcp address-pool=hs-pool interface={{.HotspotInterface}} disabled=no
/ip hotspot profile add name=hsprof use-radius=yes hotspot-address={{.DeviceIP}} \
    dns-name=hotspot.local login-by=http-chap,cookie http-cookie-lifetime=1d
/ip hotspot add name=hotspot1 interface={{.HotspotInterface}} address-pool=hs-pool profile=hsprof disabled=no

# Walled Garden for captive portal
/ip hotspot walled-garden ip add dst-host=0.0.0.0/0 action=accept
{{end}}

# --- Firewall Basic Protection ---
/ip firewall filter add chain=input action=accept protocol=icmp comment="Allow ICMP"
/ip firewall filter add chain=input action=accept connection-state=established,related comment="Allow Established"
/ip firewall filter add chain=input action=accept src-address={{.Gateway}}/24 comment="Allow LAN"
/ip firewall filter add chain=input action=drop in-interface=ether1 comment="Drop WAN Input"

# --- Logging to Syslog ---
/system logging action add name=remote remote={{.RadiusServer}} syslog-facility=local0
/system logging add topics=radius,warning,error action=remote

# [ZTP] Configuration Applied Successfully
`

// RenderMikrotikConfig generates RouterOS configuration from template
func RenderMikrotikConfig(cfg TemplateConfig) (string, error) {
	tmpl, err := template.New("mikrotik").Parse(mikrotikBaseTemplate)
	if err != nil {
		return "", err
	}

	var buf bytes.Buffer
	if err := tmpl.Execute(&buf, cfg); err != nil {
		return "", err
	}

	return buf.String(), nil
}

// ═══════════════════════════════════════════════════════════════════════════════
// TEMPLATE REGISTRY
// ═══════════════════════════════════════════════════════════════════════════════

type TemplateRenderer func(cfg TemplateConfig) (string, error)

var templateRegistry = map[string]TemplateRenderer{
	"mikrotik": RenderMikrotikConfig,
	// Future: Add more vendors
	// "cisco":    RenderCiscoConfig,
	// "ubiquiti": RenderUniFiConfig,
}

// GetTemplate returns renderer for a given vendor
func GetTemplate(vendor string) TemplateRenderer {
	if render, ok := templateRegistry[vendor]; ok {
		return render
	}
	return nil
}

// SupportedTemplates returns list of available templates
func SupportedTemplates() []string {
	keys := make([]string, 0, len(templateRegistry))
	for k := range templateRegistry {
		keys = append(keys, k)
	}
	return keys
}
