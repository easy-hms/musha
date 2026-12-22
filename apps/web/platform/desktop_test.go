package platform

import (
	"bytes"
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
		if expected := `{"hasKey":true,"port":8123,"staffUrl":"` + scenario.staffURL + `"}`; strings.TrimSpace(output.String()) != expected {
			t.Fatalf("unexpected settings for %q: %s", scenario.url, output.String())
		}
	}
	t.Setenv("DATABASE_URL", "sqlite:other.sqlite")
	if err := DesktopSettings(&bytes.Buffer{}); err == nil {
		t.Fatal("an unmanaged database was accepted")
	}
}
