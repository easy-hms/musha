package platform

import (
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
)

func TestLANAddressesMustBeResolvableNames(t *testing.T) {
	for value, expected := range map[string]string{
		"Front-Desk.local.":  "front-desk.local",
		"clinic.home.arpa":   "clinic.home.arpa",
		" reception.local ":  "reception.local",
		"192.168.1.20":       "",
		"[::1]":              "",
		"localhost":          "",
		"clinic.localhost":   "",
		"frontdesk":          "",
		"front_desk.local":   "",
		"-desk.local":        "",
		"clinic..home.arpa":  "",
		"https://clinic.lan": "",
	} {
		address, err := normalizeLANAddress(value)
		if address != expected || (err == nil) != (expected != "") {
			t.Errorf("normalizeLANAddress(%q) = %q, %v", value, address, err)
		}
	}
}

func TestSuggestedLANAddressUsesTheHostLabel(t *testing.T) {
	for hostname, expected := range map[string]string{
		"Front-Desk":            "front-desk.local",
		"FRONT_DESK.corp.local": "front-desk.local",
		"Reception's Mac":       "reception-s-mac.local",
		"localhost":             "",
		"":                      "",
		"--":                    "",
	} {
		if suggestion := suggestedLANAddress(hostname); suggestion != expected {
			t.Errorf("suggestedLANAddress(%q) = %q, want %q", hostname, suggestion, expected)
		}
		if expected != "" {
			if _, err := normalizeLANAddress(expected); err != nil {
				t.Errorf("suggestion %q is not accepted: %v", expected, err)
			}
		}
	}
}

func TestConfigureLANHTTPSWritesProxyAndSecureOrigin(t *testing.T) {
	t.Setenv("SERVER_HOST", "127.0.0.1")
	t.Setenv("SERVER_PORT", "8123")
	root := t.TempDir()
	env := "APP_KEY=keep-this\nAPP_URL=http://127.0.0.1:8000\nexport EASY_HMS_LOCAL_TRUST_LOOPBACK_PROXY=false"
	if err := os.WriteFile(filepath.Join(root, ".env"), []byte(env), 0o600); err != nil {
		t.Fatal(err)
	}

	if _, err := configureLANHTTPS(root, "first.local", 443); err != nil {
		t.Fatal(err)
	}
	origin, err := configureLANHTTPS(root, "Front-Desk.local", 8443)
	if err != nil {
		t.Fatal(err)
	}
	if origin != "https://front-desk.local:8443" {
		t.Fatalf("unexpected origin %q", origin)
	}

	written := readProtected(t, filepath.Join(root, ".env"))
	for _, line := range []string{"APP_KEY=keep-this", "APP_URL=https://front-desk.local:8443", "SESSION_SECURE_COOKIE=true", "EASY_HMS_LOCAL_TRUST_LOOPBACK_PROXY=true"} {
		if strings.Count(written, line) != 1 {
			t.Errorf(".env should contain %q once:\n%s", line, written)
		}
	}
	if strings.Count(written, "APP_URL=") != 1 || strings.Count(written, "EASY_HMS_LOCAL_TRUST_LOOPBACK_PROXY=") != 1 {
		t.Errorf(".env has duplicate keys:\n%s", written)
	}

	caddyfile := readProtected(t, filepath.Join(root, "Caddyfile"))
	for _, directive := range []string{"admin off", "skip_install_trust", "protocols h1 h2", "storage file_system storage/caddy",
		"https://front-desk.local:8443 {", "tls internal", "reverse_proxy 127.0.0.1:8123"} {
		if !strings.Contains(caddyfile, directive) {
			t.Errorf("Caddyfile is missing %q:\n%s", directive, caddyfile)
		}
	}
	if strings.Contains(caddyfile, "first.local") {
		t.Errorf("Caddyfile kept the previous address:\n%s", caddyfile)
	}
}

func TestConfigureLANHTTPSRefusesAnExposedOrConflictingUpstream(t *testing.T) {
	root := t.TempDir()
	t.Setenv("SERVER_PORT", "8000")
	t.Setenv("SERVER_HOST", "0.0.0.0")
	if _, err := configureLANHTTPS(root, "front-desk.local", 443); err == nil {
		t.Fatal("a LAN-bound upstream was accepted")
	}
	t.Setenv("SERVER_HOST", "127.0.0.1")
	if _, err := configureLANHTTPS(root, "front-desk.local", 8000); err == nil {
		t.Fatal("the proxy was allowed to reuse the server port")
	}
	if _, err := configureLANHTTPS(root, "192.168.1.20", 443); err == nil {
		t.Fatal("an IP address was accepted")
	}
	if _, err := os.Stat(filepath.Join(root, "Caddyfile")); !os.IsNotExist(err) {
		t.Fatalf("a refused configuration wrote a Caddyfile: %v", err)
	}
}

func readProtected(t *testing.T, path string) string {
	t.Helper()
	info, err := os.Stat(path)
	if err != nil {
		t.Fatal(err)
	}
	if runtime.GOOS != "windows" && info.Mode().Perm() != 0o600 {
		t.Errorf("%s has mode %v", path, info.Mode().Perm())
	}
	contents, err := os.ReadFile(path)
	if err != nil {
		t.Fatal(err)
	}
	return string(contents)
}
