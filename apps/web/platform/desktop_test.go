package platform

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/pem"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func TestDesktopSettingsExposeOnlySafeConnectionInformation(t *testing.T) {
	t.Setenv("DATABASE_URL", "sqlite:storage/database.sqlite")
	t.Setenv("DB_WRITE_URL", "")
	t.Setenv("DB_CONNECTION", "")
	t.Setenv("DB_READ_HOSTS", "")
	t.Setenv("APP_KEY", "never-export-this-value")
	t.Setenv("SERVER_PORT", "8123")
	for _, scenario := range []struct {
		url, staffURL string
	}{
		{"https://clinic.home.arpa/", "https://clinic.home.arpa"},
		{"https://user:password@clinic.home.arpa", ""},
		{"https://127.0.0.1", ""},
		{"http://clinic.home.arpa", ""},
	} {
		t.Setenv("APP_URL", scenario.url)
		var output bytes.Buffer
		if err := DesktopSettings(&output); err != nil {
			t.Fatal(err)
		}
		expected := `{"hasKey":true,"port":8123,"staffUrl":"` + scenario.staffURL + `","suggestedAddress":"` + suggestedLANAddress(localHostName()) + `","certificateFingerprint":""}`
		if strings.TrimSpace(output.String()) != expected {
			t.Fatalf("unexpected settings for %q: %s", scenario.url, output.String())
		}
	}
	t.Setenv("DATABASE_URL", "sqlite:other.sqlite")
	if err := DesktopSettings(&bytes.Buffer{}); err == nil {
		t.Fatal("an unmanaged database was accepted")
	}
}

func TestClinicRootFingerprintMatchesTheCertificateDER(t *testing.T) {
	t.Chdir(t.TempDir())
	if clinicRootFingerprint() != "" {
		t.Fatal("a fingerprint was reported before Caddy created its root")
	}
	directory := filepath.Join("storage", "caddy", "pki", "authorities", "local")
	if err := os.MkdirAll(directory, 0o700); err != nil {
		t.Fatal(err)
	}
	der := []byte("synthetic certificate bytes")
	if err := os.WriteFile(filepath.Join(directory, "root.crt"), pem.EncodeToMemory(&pem.Block{Type: "CERTIFICATE", Bytes: der}), 0o600); err != nil {
		t.Fatal(err)
	}
	sum := sha256.Sum256(der)
	if fingerprint := clinicRootFingerprint(); fingerprint != strings.ToUpper(strings.Join(hexPairs(sum[:]), ":")) {
		t.Fatalf("unexpected fingerprint %q", fingerprint)
	}
}

func hexPairs(bytes []byte) []string {
	pairs := make([]string, len(bytes))
	for i, b := range bytes {
		pairs[i] = hex.EncodeToString([]byte{b})
	}
	return pairs
}
