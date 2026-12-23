package platform

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"net"
	"net/url"
	"os"
	"os/exec"
	"runtime"
	"strconv"
	"strings"

	laravel "go.laravel.com"
	"go.laravel.com/config"
)

func desktopConfig() (*config.Env, *config.Config, error) {
	env := config.ReadEnv(".")
	cfg := config.FromEnv(env)
	if err := env.Err(); err != nil {
		return nil, nil, err
	}
	if cfg.Database.URL != "sqlite:storage/database.sqlite" || cfg.Database.WriteURL != "" ||
		cfg.Database.Default != "" || len(cfg.Database.ReadHosts) != 0 {
		return nil, nil, errors.New("the desktop launcher requires the managed SQLite database")
	}
	return env, cfg, nil
}

func DesktopSettings(output io.Writer) error {
	_, cfg, err := desktopConfig()
	if err != nil {
		return err
	}
	staffURL := ""
	if candidate, err := url.Parse(cfg.App.URL); err == nil && candidate.Scheme == "https" && candidate.Hostname() != "" &&
		candidate.User == nil && candidate.RawQuery == "" && candidate.Fragment == "" && (candidate.Path == "" || candidate.Path == "/") {
		host := strings.TrimSuffix(strings.ToLower(candidate.Hostname()), ".")
		address := net.ParseIP(host)
		if host != "localhost" && !strings.HasSuffix(host, ".localhost") && !address.IsLoopback() && !address.IsUnspecified() {
			staffURL = "https://" + candidate.Host
		}
	}
	return json.NewEncoder(output).Encode(struct {
		HasKey           bool   `json:"hasKey"`
		Port             int    `json:"port"`
		StaffURL         string `json:"staffUrl"`
		SuggestedAddress string `json:"suggestedAddress"`
		Certificate      string `json:"certificateFingerprint"`
	}{cfg.App.Key != "", cfg.Server.Port, staffURL, suggestedLANAddress(localHostName()), clinicRootFingerprint()})
}

// clinicRootFingerprint lets the host operator compare the public root that
// staff devices are asked to trust. Caddy creates it on first start.
func clinicRootFingerprint() string {
	contents, err := os.ReadFile("storage/caddy/pki/authorities/local/root.crt")
	if err != nil {
		return ""
	}
	block, _ := pem.Decode(contents)
	if block == nil || block.Type != "CERTIFICATE" {
		return ""
	}
	sum := sha256.Sum256(block.Bytes)
	pairs := make([]string, len(sum))
	for i, b := range sum {
		pairs[i] = fmt.Sprintf("%02X", b)
	}
	return strings.Join(pairs, ":")
}

// localHostName prefers the macOS Bonjour name, which is the name other devices
// resolve under .local and can differ from the network-assigned hostname.
func localHostName() string {
	if runtime.GOOS == "darwin" {
		if name, err := exec.Command("/usr/sbin/scutil", "--get", "LocalHostName").Output(); err == nil {
			return strings.TrimSpace(string(name))
		}
	}
	name, _ := os.Hostname()
	return name
}

func ServeDesktop(control io.Reader) error {
	env, cfg, err := desktopConfig()
	if err != nil {
		return err
	}
	if err := env.Export(); err != nil {
		return err
	}
	options := Options()
	options.Config, options.Env = cfg, env
	app, err := laravel.New(options)
	if err != nil {
		return err
	}
	defer app.Close()
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	go func() {
		_, _ = io.Copy(io.Discard, control)
		cancel()
	}()
	return app.Serve(ctx, net.JoinHostPort("127.0.0.1", strconv.Itoa(cfg.Server.Port)))
}
